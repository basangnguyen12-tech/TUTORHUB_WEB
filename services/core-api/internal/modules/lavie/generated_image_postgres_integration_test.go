//go:build integration

package lavie

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"io"
	"net/url"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
	"github.com/tutorhub-v2/core-api/internal/platform/objectstorage"
)

type lostImagePut struct{ attachmentFixtureStore }

func (f *lostImagePut) PutVersioned(_ context.Context, key string, body io.Reader, _ int64, _ string) (objectstorage.PutResult, error) {
	f.data, _ = io.ReadAll(body)
	f.key, f.latest = key, "first"
	return objectstorage.PutResult{}, errors.New("lost response")
}

func generatedImageFixture(t *testing.T, db *pgxpool.Pool, base *Service, student, teacher, foreign Actor) {
	ctx := t.Context()
	exec := func(q string, args ...any) {
		t.Helper()
		if _, err := db.Exec(ctx, q, args...); err != nil {
			t.Fatal(err)
		}
	}
	cfg := base.cfg
	cfg.ImageMicros, cfg.ModelImage = 53000, "gpt-image-2"
	s := NewService(base.Store, cfg, base.chat, base.moderation, nil).WithAttachments(NewAttachmentService(base.Store, "test", nil)).WithImageProvider(fakeProvider{})
	imgRequest := func(text string) RunInput {
		return RunInput{Text: text, Mode: "tutor", Action: "send", Key: uuid.New(), ImageGeneration: &ImageGenerationInput{AspectRatio: "16:9"}}
	}
	noop := func(string, any) error { return nil }
	if err := s.Run(ctx, student, imgRequest("diagram"), noop); !errors.Is(err, featurecontrol.ErrFeatureDisabled) {
		t.Fatal("disabled image feature", err)
	}
	exec(`INSERT INTO tutorhub.tenant_feature_overrides(tenant_id,feature_key,enabled,updated_by) VALUES($1,'lavie_image_generation',true,$2)`, student.Tenant, student.User)
	exec(`UPDATE tutorhub.memberships SET role='teacher' WHERE tenant_id=$1 AND user_id=$2`, teacher.Tenant, teacher.User)
	run := func(in RunInput) (Message, []string, uuid.UUID) {
		t.Helper()
		var m Message
		var events []string
		var thread uuid.UUID
		err := s.Run(ctx, student, in, func(event string, data any) error {
			events = append(events, event)
			if event == "run.started" {
				thread = data.(map[string]any)["thread_id"].(uuid.UUID)
			}
			if event == "run.completed" {
				m = data.(map[string]any)["assistant_message"].(Message)
			}
			return nil
		})
		if err != nil {
			t.Fatal(err)
		}
		return m, events, thread
	}
	usage := func() Limit {
		t.Helper()
		u, err := s.Usage(ctx, student)
		if err != nil {
			t.Fatal(err)
		}
		return u.ImagesOut
	}
	natural := imgRequest("#image draw a flower")
	natural.ImageGeneration = nil
	m, events, _ := run(natural)
	if m.Status != "complete" || slices.Contains(events, "image.started") || usage() != (Limit{Used: 0, Limit: 5}) {
		t.Fatal("unconfirmed request consumed images", m.Status, events, usage())
	}
	m, events, _ = run(imgRequest("#blocked"))
	if m.Status != "blocked" || slices.Contains(events, "image.started") || usage().Used != 0 {
		t.Fatal("input moderation", events)
	}
	_, events, _ = run(imgRequest("#image-error"))
	if !slices.Contains(events, "run.error") || usage().Used != 0 {
		t.Fatal("provider failure charged quota", events)
	}
	m, events, _ = run(imgRequest("#image-unsafe"))
	if m.Status != "blocked" || !slices.Contains(events, "image.started") || slices.Contains(events, "image.completed") || usage().Used != 1 {
		t.Fatal("image output moderation", m.Status, events)
	}
	var artifacts, safety, cost int
	if err := db.QueryRow(ctx, `SELECT (SELECT count(*) FROM tutorhub.lavie_generated_images WHERE message_id=$1),(SELECT count(*) FROM tutorhub.lavie_safety_events WHERE message_id=$1),cost_micros_usd FROM tutorhub.lavie_messages WHERE id=$1`, m.ID).Scan(&artifacts, &safety, &cost); err != nil || artifacts != 0 || safety != 1 || cost != 53000 {
		t.Fatal("blocked storage or cost", artifacts, safety, cost, err)
	}
	confirmed := imgRequest("Minh họa một bông hoa")
	m, events, thread := run(confirmed)
	want := []string{"run.started", "image.started", "image.completed", "text.delta", "run.completed"}
	if !slices.Equal(events, want) || len(m.GeneratedImages) != 1 || m.Status != "complete" {
		t.Fatal("image events", events)
	}
	img := m.GeneratedImages[0]
	ref := imageReference(img.ImageID)
	if !strings.HasPrefix(m.Content[img.MessageOffset:], ref) || !img.AIGenerated || img.Width != 160 || img.Height != 90 || img.AspectRatio != "16:9" {
		t.Fatal("metadata or offset")
	}
	cap, err := s.IssueImageDownload(ctx, student, img.ImageID, "attachment")
	if err != nil || time.Until(cap.ExpiresAt) > 2*time.Minute {
		t.Fatal("download", err)
	}
	path, err := url.Parse(cap.URL)
	if err != nil {
		t.Fatal(err)
	}
	token := path.Query().Get("cap")
	data, err := s.ImageContent(ctx, student, img.ImageID, token, "attachment")
	hash := sha256.Sum256(data)
	if err != nil || len(data) != img.Size || hex.EncodeToString(hash[:]) != img.SHA256 || !bytes.Contains(data, []byte(provenanceText)) {
		t.Fatal("signed content", err)
	}
	if _, err = s.ImageContent(ctx, student, img.ImageID, token, "inline"); !errors.Is(err, ErrMissing) {
		t.Fatal("disposition was not bound")
	}
	for _, outsider := range []Actor{teacher, foreign} {
		if _, err = s.IssueImageDownload(ctx, outsider, img.ImageID, "inline"); !errors.Is(err, ErrMissing) {
			t.Fatal("outsider capability", err)
		}
		if _, err = s.ImageContent(ctx, outsider, img.ImageID, token, "attachment"); !errors.Is(err, ErrMissing) {
			t.Fatal("outsider content", err)
		}
	}
	replayed, replayEvents, _ := run(confirmed)
	if !slices.Equal(events, replayEvents) || !slices.Equal(m.GeneratedImages, replayed.GeneratedImages) || usage().Used != 2 {
		t.Fatal("image replay", replayEvents)
	}
	if err = s.Hide(ctx, student, thread); err != nil {
		t.Fatal(err)
	}
	if _, err = s.ImageContent(ctx, student, img.ImageID, token, "attachment"); !errors.Is(err, ErrMissing) {
		t.Fatal("hidden image", err)
	}
	b2 := &lostImagePut{}
	s.WithAttachments(NewAttachmentService(base.Store, "test", b2))
	m, _, _ = run(imgRequest("A pond"))
	if len(m.GeneratedImages) != 1 || b2.read != "first" {
		t.Fatal("PUT recovery")
	}
	b2.latest = "later"
	if _, err = s.IssueImageDownload(ctx, student, m.GeneratedImages[0].ImageID, "inline"); err != nil || b2.download != "first" {
		t.Fatal("version pin", err)
	}
	s.WithAttachments(NewAttachmentService(base.Store, "test", nil))
	var wg sync.WaitGroup
	result := make(chan error, 8)
	for range 8 {
		wg.Add(1)
		go func() { defer wg.Done(); result <- s.Run(ctx, teacher, imgRequest("rain"), noop) }()
	}
	wg.Wait()
	close(result)
	accepted, limited := 0, 0
	for e := range result {
		if e == nil {
			accepted++
		} else if _, ok := RetryAfter(e); ok {
			limited++
		} else {
			t.Fatal("concurrent image run", e)
		}
	}
	if accepted != 5 || limited != 3 {
		t.Fatal("quota", accepted, limited)
	}
}
