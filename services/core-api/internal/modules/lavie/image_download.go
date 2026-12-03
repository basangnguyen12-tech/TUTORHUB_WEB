package lavie

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/tutorhub-v2/core-api/internal/platform/objectstorage"
)

func imageDisposition(value string) (string, error) {
	switch value {
	case "", "inline":
		return "inline", nil
	case "attachment":
		return value, nil
	default:
		return "", ErrInvalid
	}
}

func (s *Service) imageSignature(a Actor, id uuid.UUID, expires, disposition string) string {
	mac := hmac.New(sha256.New, s.downloadKey[:])
	mac.Write([]byte("lavie-image-download\x00"))
	mac.Write(a.Tenant[:])
	mac.Write(a.User[:])
	mac.Write(id[:])
	mac.Write([]byte(disposition + "\x00" + expires))
	return hex.EncodeToString(mac.Sum(nil))
}

func (s *Service) IssueImageDownload(ctx context.Context, a Actor, id uuid.UUID, disposition string) (out AttachmentDownload, err error) {
	if !s.AttachmentService.available() {
		return out, ErrStorageUnavailable
	}
	disposition, err = imageDisposition(disposition)
	if err != nil {
		return out, err
	}
	backend, key, version, _, retention, err := s.imageRow(ctx, a, id, false)
	if err != nil {
		return out, err
	}
	now := time.Now().UTC()
	expires := now.Add(attachmentDownloadTTL)
	if expires.After(retention) {
		expires = retention
	}
	expires = expires.Truncate(time.Second)
	if !expires.After(now) {
		return out, ErrMissing
	}
	out = AttachmentDownload{Method: http.MethodGet, ExpiresAt: expires}
	if backend == "inline_dev" && s.inline {
		exp := strconv.FormatInt(expires.Unix(), 10)
		out.URL = "/api/v1/tenants/" + a.Tenant.String() + "/lavie/images/" + id.String() + "/content?disposition=" + disposition + "&cap=" + exp + "." + s.imageSignature(a, id, exp, disposition)
		return out, nil
	}
	if backend != "b2" || s.objects == nil || version == "" {
		return AttachmentDownload{}, ErrStorageUnavailable
	}
	presigned, err := s.objects.PresignDownload(ctx, objectstorage.DownloadPresignInput{Key: key, VersionID: version, ContentType: "image/png", ContentDisposition: disposition, Expires: expires.Sub(now)})
	if err != nil || presigned.URL == "" || presigned.Method != http.MethodGet {
		return AttachmentDownload{}, ErrStorageUnavailable
	}
	out.URL = presigned.URL
	return out, nil
}

func (s *Service) ImageContent(ctx context.Context, a Actor, id uuid.UUID, capability, disposition string) ([]byte, error) {
	if !s.AttachmentService.available() || !s.inline {
		return nil, ErrMissing
	}
	disposition, err := imageDisposition(disposition)
	if err != nil {
		return nil, err
	}
	exp, sig, ok := strings.Cut(capability, ".")
	unix, err := strconv.ParseInt(exp, 10, 64)
	if !ok || err != nil || time.Now().Unix() >= unix || !hmac.Equal([]byte(sig), []byte(s.imageSignature(a, id, exp, disposition))) {
		return nil, ErrMissing
	}
	backend, _, _, data, _, err := s.imageRow(ctx, a, id, true)
	if err != nil {
		return nil, err
	}
	if backend != "inline_dev" || len(data) == 0 {
		return nil, ErrMissing
	}
	return data, nil
}
