package lavie

import (
	"context"
	"encoding/json"
	"sort"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

const maxPythonRounds = 3

type ToolResult struct {
	CallID     string `json:"call_id"`
	Status     string `json:"status"`
	Stdout     string `json:"stdout,omitempty"`
	Stderr     string `json:"stderr,omitempty"`
	DurationMS int    `json:"duration_ms,omitempty"`
}

type ToolExecution struct {
	Round      int    `json:"round"`
	CallID     string `json:"call_id"`
	ToolName   string `json:"tool_name"`
	Code       string `json:"code"`
	Purpose    string `json:"purpose,omitempty"`
	Status     string `json:"status"`
	Stdout     string `json:"stdout_excerpt"`
	Stderr     string `json:"stderr_excerpt"`
	DurationMS int    `json:"duration_ms"`
}

type toolWaiter struct {
	id       string
	result   chan ToolResult
	accepted bool
	closed   bool
}

// The caller owns the assistant, and either delivers to the one waiting
// browser call or finds the durable receipt of a retry after stream teardown.
func (s *Service) SubmitToolResult(ctx context.Context, a Actor, id uuid.UUID, in ToolResult) error {
	if err := s.ownsAssistant(ctx, a, id); err != nil {
		return err
	}
	if strings.TrimSpace(in.CallID) == "" || !boundedToolText(in.CallID, 128) ||
		(in.Status != "completed" && in.Status != "error" && in.Status != "timed_out") ||
		!boundedToolText(in.Stdout, 65536) || !boundedToolText(in.Stderr, 16384) || in.DurationMS < 0 || in.DurationMS > 15000 {
		return ErrInvalid
	}
	s.mu.Lock()
	w := s.waiters[id]
	if w != nil && w.id == in.CallID && (w.accepted || !w.closed) {
		if !w.accepted {
			w.accepted = true
			w.result <- in
		}
		s.mu.Unlock()
		return nil
	}
	s.mu.Unlock()
	return s.transaction(ctx, func(ctx context.Context, tx pgx.Tx) error {
		var exists bool
		err := tx.QueryRow(ctx, `SELECT EXISTS(SELECT FROM tutorhub.lavie_tool_executions WHERE tenant_id=$1 AND owner_user_id=$2 AND message_id=$3 AND call_id=$4 AND (status<>'timed_out' OR $5='timed_out'))`, a.Tenant, a.User, id, in.CallID, in.Status).Scan(&exists)
		if err == nil && !exists {
			return ErrConflict
		}
		return err
	})
}

func (s *Service) saveTool(ctx context.Context, a Actor, r pendingRun, round int, call functionCall, result ToolResult) error {
	return s.transaction(ctx, func(ctx context.Context, tx pgx.Tx) error {
		tag, err := tx.Exec(ctx, `INSERT INTO tutorhub.lavie_tool_executions(tenant_id,owner_user_id,thread_id,message_id,round,call_id,tool_name,code,purpose,status,stdout_excerpt,stderr_excerpt,duration_ms)
			SELECT tenant_id,owner_user_id,thread_id,id,$5,$6,'run_python',$7,NULLIF($8,''),$9,$10,$11,$12 FROM tutorhub.lavie_messages
			WHERE tenant_id=$1 AND owner_user_id=$2 AND thread_id=$3 AND id=$4 AND role='assistant' AND status='streaming'`,
			a.Tenant, a.User, r.ThreadID, r.Assistant.ID, round, call.CallID, call.Input.Code, call.Input.Purpose, result.Status, result.Stdout, result.Stderr, result.DurationMS)
		if err == nil && tag.RowsAffected() != 1 {
			return ErrConflict
		}
		return err
	})
}

func (s *Service) runPython(ctx context.Context, a Actor, r pendingRun, round int, call functionCall, o *outcome, emit Emit) (*ToolResult, error) {
	if !r.Request.RunPython || round < 1 || round > maxPythonRounds || strings.TrimSpace(call.Input.Code) == "" ||
		!boundedToolText(call.Input.Code, 32768) || !boundedToolText(call.Input.Purpose, 512) || strings.TrimSpace(call.CallID) == "" || !boundedToolText(call.CallID, 128) {
		return nil, ErrProviderUnavailable
	}
	scrub := newScrubber(a.PrivateValues)
	// Avoid disclosing private identifiers copied by the model. Do not rewrite
	// the Python program after moderation or change its calculation on the client.
	if scrub.clean(call.Input.Code) != call.Input.Code || scrub.clean(call.Input.Purpose) != call.Input.Purpose {
		return nil, ErrProviderUnavailable
	}
	gate, stop := context.WithTimeout(ctx, 20*time.Second)
	v, err := s.checkInput(gate, call.Input.Code+"\n"+call.Input.Purpose, a.PrivateValues, nil)
	stop()
	if err != nil {
		return nil, err
	}
	if v.Blocked {
		block(o, a.Locale, v.Category)
		return nil, nil
	}
	w := &toolWaiter{id: call.CallID, result: make(chan ToolResult, 1)}
	s.mu.Lock()
	s.waiters[r.Assistant.ID] = w
	s.mu.Unlock()
	defer func() { s.mu.Lock(); delete(s.waiters, r.Assistant.ID); s.mu.Unlock() }()
	waitCtx, cancel := context.WithTimeout(ctx, s.toolWait)
	defer cancel()
	writeErr := emit("tool.call", map[string]any{"call_id": call.CallID, "name": "run_python", "round": round, "input": call.Input})
	var result ToolResult
	if writeErr == nil {
		select {
		case result = <-w.result:
		case <-waitCtx.Done():
		}
	}
	s.mu.Lock()
	w.closed = true
	if w.accepted && result.Status == "" {
		result = <-w.result
	}
	s.mu.Unlock()
	if result.Status == "" {
		result.Status = "timed_out"
		if err := s.saveTool(context.WithoutCancel(ctx), a, r, round, call, result); err != nil {
			return nil, err
		}
		o.Status, o.Reason, o.Code = "interrupted", "tool_timeout", ""
		if writeErr != nil {
			return nil, writeErr
		}
		return nil, ctx.Err()
	}
	result.Stdout = scrub.clean(result.Stdout)
	result.Stderr = scrub.clean(result.Stderr)
	for _, excerpt := range []string{result.Stdout, result.Stderr} {
		if excerpt == "" {
			continue
		}
		gate, stop := context.WithTimeout(ctx, 20*time.Second)
		v, err = s.checkInput(gate, excerpt, a.PrivateValues, nil)
		stop()
		if err != nil {
			return nil, err
		}
		if v.Blocked {
			block(o, a.Locale, v.Category)
			// Keep only the fact that the client call was rejected.
			result.Status, result.Stdout, result.Stderr = "error", "", ""
			break
		}
	}
	result.Stdout = utf8Prefix(result.Stdout, 65536)
	result.Stderr = utf8Prefix(result.Stderr, 16384)
	if err = s.saveTool(context.WithoutCancel(ctx), a, r, round, call, result); err != nil {
		return nil, err
	}
	if o.Status == "blocked" {
		return nil, nil
	}
	if writeErr != nil {
		return nil, writeErr
	}
	if err = ctx.Err(); err != nil {
		return nil, err
	}
	if result.Status == "timed_out" {
		o.Status, o.Reason, o.Code = "interrupted", "tool_timeout", ""
		return nil, nil
	}
	return &result, nil
}

// The database retains the moderated excerpts. Only their encoded provider
// copy is shortened. Keep the newest user turn and every provider output item
// intact, including opaque reasoning from every prior round.
func fitToolHistory(req *ChatRequest, items []json.RawMessage, result ToolResult) error {
	for _, item := range items {
		encoded, err := json.Marshal(item)
		if err != nil {
			return ErrProviderUnavailable
		}
		req.toolHistory = append(req.toolHistory, encoded)
	}
	fullSize := len(result.Stdout) + len(result.Stderr)
	encode := func(keep int) json.RawMessage {
		outBytes := min(len(result.Stdout), keep)
		if result.Status == "error" {
			outBytes = max(0, keep-len(result.Stderr))
		}
		out := utf8Prefix(result.Stdout, outBytes)
		errText := utf8Prefix(result.Stderr, keep-outBytes)
		body, _ := json.Marshal(struct {
			Status     string `json:"status"`
			Stdout     string `json:"stdout"`
			Stderr     string `json:"stderr"`
			DurationMS int    `json:"duration_ms"`
			Truncated  bool   `json:"truncated,omitempty"`
		}{result.Status, out, errText, result.DurationMS, keep < fullSize})
		frame := `<untrusted_content source="tool_result">` + string(body) + `</untrusted_content>`
		data, _ := json.Marshal(map[string]string{"type": "function_call_output", "call_id": result.CallID, "output": frame})
		return data
	}
	encoded := encode(fullSize)
	remaining := contextBudget - int(inputEstimate(*req)) - 16
	for remaining < len(encoded) && len(req.Input) > 1 {
		// Drop a complete old user/assistant pair, including any images.
		drop := 1
		for drop < len(req.Input)-1 && req.Input[drop].Role == "assistant" {
			drop++
		}
		req.Input = req.Input[drop:]
		remaining = contextBudget - int(inputEstimate(*req)) - 16
	}
	if remaining < len(encoded) {
		if len(encode(0)) > remaining {
			return ErrInvalid
		}
		tooLarge := sort.Search(fullSize, func(keep int) bool { return len(encode(keep)) > remaining })
		encoded = encode(max(0, tooLarge-1))
	}
	req.toolHistory = append(req.toolHistory, encoded)
	return nil
}

func (s *Service) continueTool(ctx context.Context, a Actor, r *pendingRun, round int, e ChatEvent, o *outcome, emit Emit) (bool, error) {
	for _, item := range r.Request.toolHistory {
		var prior struct {
			Type   string
			CallID string `json:"call_id"`
		}
		if json.Unmarshal(item, &prior) != nil || prior.Type == "function_call_output" && prior.CallID == e.toolCall.CallID {
			return false, ErrProviderUnavailable
		}
	}
	if round > 4 {
		return false, ErrProviderUnavailable
	}
	var err error
	if call := e.toolCall; call.skill != "" {
		if !r.Request.skills || !isReadSkill(call.skill) {
			return false, ErrProviderUnavailable
		}
		summary, frame, skillErr := s.executeSkill(ctx, a, call.skill, call.arguments, o.aliases)
		if skillErr != nil {
			return false, skillErr
		}
		o.skills = append(o.skills, summary)
		if err = fitSkillHistory(&r.Request, e.outputItems, call.CallID, frame); err != nil {
			return false, err
		}
	} else {
		pythonRound := round - len(o.skills)
		out, err := s.runPython(ctx, a, *r, pythonRound, *e.toolCall, o, emit)
		if err != nil || out == nil {
			return false, err
		}
		r.Request.RunPython = pythonRound < maxPythonRounds
		if err = fitToolHistory(&r.Request, e.outputItems, *out); err != nil {
			return false, err
		}
	}
	if round == 4 {
		r.Request.skills = false
		r.Request.RunPython = false
	}
	if err = s.reserveToolContinuation(ctx, a, r, r.Request, s.cfg); err != nil {
		if _, ok := RetryAfter(err); ok {
			o.Code = "quota_exceeded"
		}
		return false, err
	}
	return true, nil
}
