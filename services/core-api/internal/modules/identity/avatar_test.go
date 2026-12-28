package identity

import (
	"bytes"
	"context"
	"errors"
	"image"
	"image/color"
	"image/png"
	"io"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
)

func sampleAvatarPNG(t *testing.T, width, height int) []byte {
	t.Helper()
	canvas := image.NewNRGBA(image.Rect(0, 0, width, height))
	canvas.Set(0, 0, color.NRGBA{R: 21, G: 128, B: 61, A: 255})
	var buf bytes.Buffer
	if err := png.Encode(&buf, canvas); err != nil {
		t.Fatalf("encode png: %v", err)
	}
	return buf.Bytes()
}

func TestAvatarUploadReadReplaceAndDelete(t *testing.T) {
	t.Parallel()

	now := time.Date(2026, time.December, 28, 12, 0, 0, 0, time.UTC)
	userID := uuid.MustParse("3fe6c8f0-cdfc-4c8e-84e2-d3a96fef2a9a")
	sessionID := uuid.MustParse("55555555-5555-4555-8555-555555555555")
	repository := &memoryRepository{
		profile: User{
			ID:          userID,
			Email:       "sang@tutorhub.vn",
			DisplayName: "Nguyen Ba Sang",
			Locale:      "vi",
			Timezone:    "Asia/Ho_Chi_Minh",
		},
	}
	service := newTestService(t, repository, &fakeProvider{}, now)
	service.ConfigureAvatarStorage(nil, true)

	principal := Principal{
		SessionID:        sessionID,
		AuthenticatedAt:  now,
		SessionExpiresAt: now.Add(time.Hour),
		User:             repository.profile,
	}
	repository.principal = principal

	// Reject SVG/script payloads masquerading as images.
	if _, err := service.UploadAvatar(
		context.Background(),
		principal,
		[]byte(`<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`),
	); !errors.Is(err, ErrAvatarUnsupported) {
		t.Fatalf("expected ErrAvatarUnsupported for SVG, got %v", err)
	}

	firstBytes := sampleAvatarPNG(t, 32, 32)
	firstProfile, err := service.UploadAvatar(context.Background(), principal, firstBytes)
	if err != nil {
		t.Fatalf("upload first avatar: %v", err)
	}
	if !strings.HasPrefix(firstProfile.AvatarObjectKey, "avatars/"+userID.String()+"/") ||
		!strings.HasPrefix(firstProfile.AvatarURL, "/api/v1/users/"+userID.String()+"/avatar?v=") {
		t.Fatalf("unexpected first avatar metadata: %+v", firstProfile)
	}

	readContent, err := service.ReadUserAvatar(context.Background(), principal, userID)
	if err != nil {
		t.Fatalf("read own avatar: %v", err)
	}
	gotBytes, _ := io.ReadAll(readContent.Body)
	_ = readContent.Body.Close()
	if readContent.ContentType != "image/png" || !bytes.Equal(gotBytes, firstBytes) {
		t.Fatalf("unexpected avatar content: type=%s len=%d", readContent.ContentType, len(gotBytes))
	}

	// Replacing generates a fresh version URL and cleans the old object.
	secondBytes := sampleAvatarPNG(t, 48, 48)
	secondProfile, err := service.UploadAvatar(context.Background(), principal, secondBytes)
	if err != nil {
		t.Fatalf("upload second avatar: %v", err)
	}
	if secondProfile.AvatarURL == firstProfile.AvatarURL {
		t.Fatalf("expected versioned avatar_url to rotate, got %s", secondProfile.AvatarURL)
	}

	// Deleting clears both key and URL and removes stored bytes.
	clearedProfile, err := service.DeleteAvatar(context.Background(), principal)
	if err != nil {
		t.Fatalf("delete avatar: %v", err)
	}
	if clearedProfile.AvatarObjectKey != "" || clearedProfile.AvatarURL != "" {
		t.Fatalf("expected cleared avatar metadata, got %+v", clearedProfile)
	}
	if _, err := service.ReadUserAvatar(context.Background(), principal, userID); !errors.Is(err, ErrAvatarNotFound) {
		t.Fatalf("expected ErrAvatarNotFound after deletion, got %v", err)
	}
}
