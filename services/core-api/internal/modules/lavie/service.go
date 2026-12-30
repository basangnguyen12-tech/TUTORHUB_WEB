// Tệp service.go điều phối luồng suy luận chính của trợ lý học thuật Lavie AI:
//   - Kiểm tra quyền truy cập và hạn mức, kiểm duyệt an toàn nội dung đầu vào/đầu ra, phát luồng SSE và quyết toán token.
package lavie

import (
	"context"
	"errors"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/tutorhub-v2/core-api/internal/config"
)

type Emit func(event string, data any) error
type Observer interface {
	LavieRun(outcome, mode, alias string, ttft time.Duration)
	LavieUsage(alias string, input, cached, output, reasoning, cost int64)
	LavieProviderError(provider, code string)
}
type Service struct {
	domains LearningDomains
	*Store
	*AttachmentService
	quotes        QuoteReader
	cfg           config.LavieConfig
	chat          ChatProvider
	moderation    ModerationProvider
	metrics       Observer
	mu            sync.Mutex
	runs          map[uuid.UUID]context.CancelFunc
	waiters       map[uuid.UUID]*toolWaiter
	toolWait      time.Duration
	imageProvider ImageProvider
	transcriber   TranscribeProvider
	speech        SpeechProvider
	voiceManager  VoiceSessionManager
	voiceTimers   map[uuid.UUID]*time.Timer
	voiceStopped  bool
}

func NewService(store *Store, cfg config.LavieConfig, chat ChatProvider, moderation ModerationProvider, metrics Observer) *Service {
	return &Service{Store: store, cfg: cfg, chat: chat, moderation: moderation, metrics: metrics, runs: map[uuid.UUID]context.CancelFunc{}, waiters: map[uuid.UUID]*toolWaiter{}, toolWait: 20 * time.Second}
}
func (s *Service) WithQuoteReader(r QuoteReader) *Service { s.quotes = r; return s }
func (s *Service) WithAttachments(files *AttachmentService) *Service {
	s.AttachmentService = files
	return s
}
func (s *Service) Cancel(ctx context.Context, a Actor, id uuid.UUID) error {
	if err := s.ownsAssistant(ctx, a, id); err != nil {
		return err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if stop := s.runs[id]; stop != nil {
		stop()
	}
	return nil
}
func RunDuration(mode string) time.Duration {
	if mode == "deep" {
		return 8 * time.Minute
	}
	return 5 * time.Minute
}

type upstreamEvent struct {
	ready bool
	event ChatEvent
	err   error
}

type receipt struct {
	usage TokenUsage
	known bool
}

// One goroutine owns the provider stream. Its buffered receipt is independent
// of SSE backpressure so even a disconnected client can settle actual usage.
func (s *Service) pump(ctx context.Context, req ChatRequest, o *outcome) (<-chan upstreamEvent, func()) {
	ctx, stop := context.WithCancel(ctx)
	events := make(chan upstreamEvent)
	receiptCh := make(chan receipt, 1)
	reserved, cost := Reservation(req, s.cfg)
	o.UnknownTokens += reserved
	o.UnknownCost += cost
	go func() {
		var bill receipt
		defer close(events)
		defer func() { receiptCh <- bill }()
		send := func(v upstreamEvent) bool {
			select {
			case events <- v:
				return true
			case <-ctx.Done():
				return false
			}
		}
		stream, err := s.chat.Stream(ctx, req)
		if err != nil {
			var h *providerHTTPError
			bill.known = s.cfg.Provider == "fake" || (errors.As(err, &h) && h.status >= 400 && h.status < 500)
			send(upstreamEvent{err: err})
			return
		}
		defer stream.Close()
		if precise, ok := stream.(interface{ UsageSoFar() TokenUsage }); ok {
			defer func() { bill = receipt{precise.UsageSoFar(), true} }()
		}
		if !send(upstreamEvent{ready: true}) {
			return
		}
		for {
			ev, err := stream.Next()
			terminal := ev.Kind == "completed" || ev.Kind == "incomplete"
			if terminal && err == nil {
				bill = receipt{ev.Usage, true}
			}
			if !send(upstreamEvent{event: ev, err: err}) || terminal || err != nil {
				return
			}
		}
	}()
	return events, func() {
		stop()
		select {
		case bill := <-receiptCh:
			if bill.known {
				o.UnknownTokens -= reserved
				o.UnknownCost -= cost
				u := bill.usage
				o.Tokens.Input += u.Input
				o.Tokens.Output += u.Output
				o.Tokens.CachedInput += u.CachedInput
				o.Tokens.Reasoning += u.Reasoning
				actualCost := CostMicros(s.cfg.Rates(req.Alias), u)
				o.Cost += actualCost
				if s.metrics != nil {
					s.metrics.LavieUsage(req.Alias, u.Input, u.CachedInput, u.Output, u.Reasoning, actualCost)
				}
			}
		case <-time.After(time.Second):
			// An adapter that fails to honor cancellation retains its reservation.
		}
	}
}

type verdict struct {
	result ModerationResult
	err    error
}

func (s *Service) check(ctx context.Context, text string, private []string) (ModerationResult, error) {
	checkCtx, stop := context.WithTimeout(ctx, 2*time.Second)
	defer stop()
	return s.moderation.Check(checkCtx, text, private)
}

func startPayload(r pendingRun) any {
	return map[string]any{"run_id": r.Assistant.ID, "thread_id": r.ThreadID, "thread_created": r.Created, "user_message": r.User, "assistant_message_id": r.Assistant.ID, "mode": r.Assistant.Mode, "model_alias": r.Assistant.Alias}
}
func emitError(emit Emit, code string) error {
	return emit("run.error", map[string]any{"type": "urn:tutorhub:problem:http-503", "title": "Lavie run failed", "code": code, "retryable": true})
}
func emitComplete(emit Emit, m Message, reason string, u TokenUsage, cost int64) error {
	return emit("run.completed", map[string]any{"status": m.Status, "finish_reason": reason, "assistant_message": m, "usage": map[string]int64{"input_tokens": u.Input, "cached_input_tokens": u.CachedInput, "output_tokens": u.Output, "reasoning_tokens": u.Reasoning, "cost_micros_usd": cost}})
}
func (s *Service) Run(parent context.Context, a Actor, in RunInput, emit Emit) error {
	if !in.valid() {
		return ErrInvalid
	}
	quote, err := s.snapshotQuote(parent, a, in.Quote)
	if err != nil {
		return err
	}
	r, err := s.beginRun(parent, a, in, s.cfg, quote)
	if err != nil {
		return err
	}
	ctx, cancel := context.WithTimeout(parent, RunDuration(in.Mode))
	defer cancel()
	if r.Replay {
		return s.replay(ctx, a, r, emit)
	}
	// Use the same redaction inputs for output moderation and title checks.
	a.PrivateValues = r.Request.PrivateValues
	s.mu.Lock()
	s.runs[r.Assistant.ID] = cancel
	s.mu.Unlock()
	defer func() { s.mu.Lock(); delete(s.runs, r.Assistant.ID); s.mu.Unlock() }()
	started := time.Now()
	o := outcome{Status: "failed", Reason: "provider_error", Code: "lavie_provider_error"}
	opened := false
	if r.ImageGeneration != nil {
		err = s.generateImage(ctx, a, r, &o, emit, &opened)
	} else if err = s.loadImages(ctx, a, r.Request.Input); err == nil {
		err = s.generate(ctx, a, &r, &o, started, emit, &opened)
	}
	if o.Status != "blocked" && err != nil && (ctx.Err() != nil || errors.Is(err, errClientWrite)) {
		o.Status = "interrupted"
		o.Reason = "cancelled"
		o.Code = ""
	}
	if r.Title && o.Status == "complete" && ctx.Err() == nil {
		s.title(ctx, a, r, &o)
	}
	cancel()
	// Request cancellation must not cancel the write that persists partial output
	// and settles its reservation. The update is guarded by status='streaming'.
	var m Message
	var title string
	var saveErr error
	for attempt := 0; attempt < 2; attempt++ {
		m, title, saveErr = s.finish(context.WithoutCancel(parent), a, r, o)
		if saveErr == nil {
			break
		}
	}
	if saveErr != nil {
		if opened {
			return emitError(emit, "lavie_unavailable")
		}
		return ErrUnavailable
	}
	if s.metrics != nil {
		s.metrics.LavieRun(o.Status, in.Mode, r.Assistant.Alias, time.Duration(o.TTFT)*time.Millisecond)
		if o.Code != "" {
			s.metrics.LavieProviderError(s.cfg.Provider, o.Code)
		}
	}
	if !opened {
		if _, ok := RetryAfter(err); ok {
			return err
		}
		if errors.Is(err, ErrStorageUnavailable) {
			return err
		}
		return ErrUnavailable
	}
	if title != "" {
		if e := emit("thread.updated", map[string]any{"thread_id": r.ThreadID, "title": title}); e != nil {
			return e
		}
	}
	if o.Status == "failed" {
		return emitError(emit, o.Code)
	}
	return emitComplete(emit, m, o.Reason, o.Tokens, o.Cost)
}

func (s *Service) loadImages(ctx context.Context, a Actor, turns []ChatTurn) error {
	for i := range turns {
		turn := &turns[i]
		loaded := turn.Images[:0]
		omitted := false
		for _, img := range turn.Images {
			var err error
			if s.AttachmentService == nil {
				err = ErrStorageUnavailable
			} else {
				img.Data, err = s.AttachmentService.ReadImage(ctx, a, img.attachmentID)
			}
			if err != nil {
				if ctx.Err() != nil {
					return ctx.Err()
				}
				if i == len(turns)-1 {
					return err
				}
				omitted = true
				continue
			}
			loaded = append(loaded, img)
		}
		turn.Images = loaded
		if omitted {
			turn.Content += "\n[Ảnh đính kèm ở lượt trước]"
		}
	}
	return nil
}

func (s *Service) checkInput(ctx context.Context, text string, private []string, images []ChatImage) (ModerationResult, error) {
	// Large extracts can exceed a single moderation request. Check every byte
	// with a small overlap across chunks and include images in the first call.
	text = newScrubber(private).clean(text)
	for {
		part := utf8Prefix(text, 24000)
		v, err := s.moderation.Check(ctx, part, private, images...)
		if err != nil || v.Blocked || len(part) == len(text) {
			return v, err
		}
		advance := len(utf8Prefix(part, len(part)-256))
		text = text[advance:]
		images = nil
	}
}

var errClientWrite = errors.New("lavie client disconnected")

func block(o *outcome, locale, category string) {
	o.Status = "blocked"
	o.Reason = "safety"
	o.Code = ""
	o.Category = category
	o.Text = SupportMessage(locale, category)
	o.Summary = ""
}

// Start moderation concurrently with the provider connection. Hold all deltas
// until both are ready. Closing the request cancels both external calls.
func (s *Service) generate(ctx context.Context, a Actor, r *pendingRun, o *outcome, start time.Time, emit Emit, opened *bool) (runErr error) {
	for _, turn := range r.Request.Input {
		o.ImagesIn += int64(len(turn.Images))
	}
	src, settle := s.pump(ctx, r.Request, o)
	defer func() {
		if settle != nil {
			settle()
		}
	}()
	text := r.ModerationText
	if text == "" {
		text = r.User.Content
	}
	current := r.Request.Input[len(r.Request.Input)-1]
	timeout := 2 * time.Second
	if len(current.Images) > 0 || len(text) > 24000 {
		timeout = 60 * time.Second
	}
	gateCtx, stopGate := context.WithTimeout(ctx, timeout)
	defer stopGate()
	gate := make(chan verdict, 1)
	go func() {
		v, e := s.checkInput(gateCtx, text, r.Request.PrivateValues, current.Images)
		gate <- verdict{v, e}
	}()
	writes := func(event string, data any) error {
		if err := emit(event, data); err != nil {
			return errClientWrite
		}
		return nil
	}
	expired := gateCtx.Done()
	wait := src
	for wait != nil || gate != nil {
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-expired:
			return ErrUnavailable
		case v := <-gate:
			if v.err != nil {
				return v.err
			}
			gate = nil
			expired = nil
			if v.result.Blocked {
				block(o, a.Locale, v.result.Category)
				*opened = true
				return writes("run.started", startPayload(*r))
			}
		case v, ok := <-wait:
			if !ok {
				return ErrUnavailable
			}
			if v.err != nil {
				var h *providerHTTPError
				if errors.As(v.err, &h) && h.status == 429 {
					return quotaError{time.Now().Add(h.retryAfter)}
				}
				return ErrUnavailable
			}
			if !v.ready {
				return ErrUnavailable
			}
			wait = nil
		}
	}
	*opened = true
	if err := writes("run.started", startPayload(*r)); err != nil {
		return err
	}
	o.aliases = make(map[string]uuid.UUID)
	if r.ClassID != nil {
		o.aliases["current"] = *r.ClassID
	}
	output := moderatedOutput{mode: r.Request.Mode, svc: s, actor: a, out: o, emit: writes, start: start, citations: newCitationStream(r.Documents)}
	artifacts := artifactOutput{ctx: ctx, run: *r, output: &output}
	output.parser = &artifactParser{sink: &artifacts}
	defer func() {
		// Persist the approved prefix even when the client or provider goes away.
		// A disconnected writer cannot receive the final frame, but replay can.
		if artifacts.draft != nil {
			if err := artifacts.End(false); err != nil && runErr == nil {
				runErr = err
			}
		}
		if artifacts.proseTail != "" && o.Status != "blocked" {
			if err := artifacts.finishProse(artifactMessageLimit - len(o.Text)); err != nil && runErr == nil {
				runErr = err
			}
		}
	}()
	if r.Request.Mode == "deep" {
		if err := output.reasoning("thinking", ""); err != nil {
			return err
		}
	}
	flush := time.NewTicker(350 * time.Millisecond)
	defer flush.Stop()
	checkpoint := time.NewTicker(3 * time.Second)
	defer checkpoint.Stop()
	round := 0
	for {
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-flush.C:
			if err := output.flush(ctx); err != nil || o.Status == "blocked" {
				return err
			}
		case <-checkpoint.C:
			if artifacts.draft != nil {
				continue // The open version and its message reference commit together.
			}
			if err := s.checkpoint(ctx, a, r.Assistant.ID, o.Text, o.Summary); err != nil {
				return err
			}
		case v, ok := <-src:
			if !ok || v.err != nil {
				if err := output.finishParsing(ctx, &artifacts); err != nil || o.Status == "blocked" {
					return err
				}
				return ErrUnavailable
			}
			if v.ready {
				continue
			}
			e := v.event
			switch e.Kind {
			case "text", "reasoning":
				if err := output.add(ctx, e); err != nil || o.Status == "blocked" {
					return err
				}
			case "completed", "incomplete":
				if err := output.finishParsing(ctx, &artifacts); err != nil || o.Status == "blocked" {
					return err
				}
				if e.Kind == "completed" && e.toolCall != nil {
					settle()
					settle = nil
					round++
					again, err := s.continueTool(ctx, a, r, round, e, o, writes)
					if err != nil || !again {
						return err
					}
					src, settle = s.pump(ctx, r.Request, o)
					continue
				}
				if o.Text != "" || o.Summary != "" {
					verdict, err := s.check(ctx, o.Text+"\n"+o.Summary, a.PrivateValues)
					if err != nil {
						return err
					}
					if verdict.Blocked {
						block(o, a.Locale, verdict.Category)
						return nil
					}
				}
				if output.thinking {
					if err := output.reasoning("done", ""); err != nil {
						return err
					}
				}
				o.Status = "complete"
				if e.Kind == "incomplete" {
					o.Status = "interrupted"
				}
				o.Reason = e.FinishReason
				o.Code = ""
				return nil
			default:
				return ErrUnavailable
			}
		}
	}
}

type moderatedOutput struct {
	mode                             string
	proseMetadata, reasoningMetadata metadataStream
	svc                              *Service
	actor                            Actor
	out                              *outcome
	emit                             Emit
	start                            time.Time
	kind                             string
	pending                          strings.Builder
	parser                           *artifactParser
	previousText                     string
	checkedBatch                     string // raw batch with overlap, valid only during parser callbacks
	partialRune                      string
	seq                              int
	thinking                         bool
	citations                        citationStream
}

func (m *moderatedOutput) reasoning(state, summary string) error {
	data := map[string]any{"state": state, "elapsed_ms": time.Since(m.start).Milliseconds()}
	if summary != "" {
		data["summary_delta"] = summary
	}
	m.thinking = state == "thinking"
	return m.emit("reasoning.status", data)
}

func (m *moderatedOutput) add(ctx context.Context, e ChatEvent) error {
	if e.Text == "" {
		return nil
	}
	if e.Kind != m.kind {
		if m.partialRune != "" {
			return ErrUnavailable
		}
		if err := m.flush(ctx); err != nil || m.out.Status == "blocked" {
			return err
		}
		m.kind = e.Kind
	}
	text := m.partialRune + e.Text
	m.partialRune = ""
	if !utf8.ValidString(text) {
		// A provider delta can end inside a UTF-8 code point.
		last := len(text) - 1
		for last > 0 && !utf8.RuneStart(text[last]) {
			last--
		}
		if utf8.FullRuneInString(text[last:]) || !utf8.ValidString(text[:last]) {
			return ErrUnavailable
		}
		m.partialRune, text = text[last:], text[:last]
	}
	if strings.ContainsRune(text, 0) || e.Kind == "reasoning" && len(text) > 16384-len(m.out.Summary)-m.pending.Len() {
		return ErrUnavailable
	}
	for text != "" {
		part := utf8Prefix(text, 8192)
		m.pending.WriteString(part)
		text = text[len(part):]
		if m.pending.Len() >= 1024 {
			if err := m.flush(ctx); err != nil || m.out.Status == "blocked" {
				return err
			}
		}
	}
	return nil
}

func (m *moderatedOutput) finishParsing(ctx context.Context, artifacts *artifactOutput) error {
	if m.partialRune != "" {
		return ErrUnavailable
	}
	if err := m.flush(ctx); err != nil || m.out.Status == "blocked" {
		return err
	}
	kind := m.kind
	for _, k := range []string{"reasoning", "text"} {
		m.kind = k
		if err := m.filter(ctx, "", true); err != nil || m.out.Status == "blocked" {
			return err
		}
	}
	m.kind = kind
	m.proseMetadata = metadataStream{}
	m.reasoningMetadata = metadataStream{}
	if tail := m.citations.tail; tail != "" {
		m.citations.tail = ""
		if err := m.parser.Feed(tail); err != nil {
			return err
		}
	}
	if err := m.parser.Finish(); err != nil {
		return err
	}
	if artifacts.tailFull && artifacts.started == 0 && !artifacts.degraded {
		return ErrUnavailable // Preserve the existing overflow outcome for ordinary replies.
	}
	return artifacts.finishProse(artifactMessageLimit - len(m.out.Text))
}

func (m *moderatedOutput) flush(ctx context.Context) error {
	if m.pending.Len() == 0 {
		return nil
	}
	text := m.pending.String()
	m.pending.Reset()
	return m.filter(ctx, text, false)
}

func (m *moderatedOutput) moderate(ctx context.Context, text string) error {
	previous := m.previousText
	if m.kind == "reasoning" {
		previous = m.out.Summary
	}
	// Include the preceding context so a safety signal split across adjacent
	// batches can still be classified. Never checkpoint an unchecked delta.
	checked := moderationTail(previous) + text
	v, err := m.svc.check(ctx, checked, m.actor.PrivateValues)
	if err != nil {
		return err
	}
	if v.Blocked {
		block(m.out, m.actor.Locale, v.Category)
		return nil
	}
	if m.kind == "reasoning" {
		m.out.Summary += text
		return m.reasoning("thinking", text)
	}
	if m.thinking {
		if err := m.reasoning("done", ""); err != nil {
			return err
		}
	}
	m.previousText = moderationTail(checked)
	m.checkedBatch = checked
	err = m.parser.Feed(m.citations.replace(text))
	m.checkedBatch = ""
	if errors.Is(err, errArtifactBlocked) {
		return nil
	}
	return err
}

func moderationTail(text string) string {
	offset := max(0, len(text)-1024)
	for offset < len(text) && !utf8.RuneStart(text[offset]) {
		offset++
	}
	return text[offset:]
}

func (m *moderatedOutput) emitText(text string) error {
	if text == "" {
		return nil
	}
	m.seq++
	if m.out.TTFT == 0 {
		m.out.TTFT = max(1, time.Since(m.start).Milliseconds())
	}
	m.out.Text += text
	return m.emit("text.delta", map[string]any{"seq": m.seq, "text": text})
}

func (s *Service) title(ctx context.Context, a Actor, r pendingRun, o *outcome) {
	ctx, stop := context.WithTimeout(ctx, 8*time.Second)
	defer stop()
	src, settle := s.pump(ctx, r.TitleRequest, o)
	defer settle()
	var title strings.Builder
	for {
		select {
		case <-ctx.Done():
			return
		case v, ok := <-src:
			if !ok || v.err != nil {
				return
			}
			switch v.event.Kind {
			case "text":
				if title.Len()+len(v.event.Text) > 4096 {
					return
				}
				title.WriteString(v.event.Text)
			case "completed":
				if strings.Contains(strings.ToLower(title.String()), "lavie-") {
					return
				}
				text := strings.Join(strings.Fields(title.String()), " ")
				text = newScrubber(a.PrivateValues).clean(text)
				runes := []rune(text)
				text = string(runes[:min(60, len(runes))])
				if text != "" && !strings.ContainsRune(text, 0) {
					check, err := s.check(ctx, text, a.PrivateValues)
					if err == nil && !check.Blocked {
						o.Title = text
					}
				}
				return
			case "incomplete":
				return
			}
		}
	}
}
