package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"image"
	"image/color"
	"image/png"
	"io"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/tutorhub-v2/core-api/internal/modules/identity"
)

type fakeAvatarIdentityService struct {
	*fakeIdentityService
	uploaded []byte
	avatar   map[uuid.UUID][]byte
}

func (service *fakeAvatarIdentityService) UploadAvatar(
	_ context.Context,
	principal identity.Principal,
	content []byte,
) (identity.User, error) {
	if bytes.HasPrefix(content, []byte("<svg")) {
		return identity.User{}, identity.ErrAvatarUnsupported
	}
	service.uploaded = append([]byte(nil), content...)
	if service.avatar == nil {
		service.avatar = make(map[uuid.UUID][]byte)
	}
	service.avatar[principal.User.ID] = service.uploaded
	user := principal.User
	user.AvatarObjectKey = "avatars/" + user.ID.String() + "/test.png"
	user.AvatarURL = identity.AvatarURL(user.ID, user.AvatarObjectKey)
	return user, nil
}

func (service *fakeAvatarIdentityService) DeleteAvatar(
	_ context.Context,
	principal identity.Principal,
) (identity.User, error) {
	delete(service.avatar, principal.User.ID)
	user := principal.User
	user.AvatarObjectKey = ""
	user.AvatarURL = ""
	return user, nil
}

func (service *fakeAvatarIdentityService) ReadUserAvatar(
	_ context.Context,
	_ identity.Principal,
	targetUserID uuid.UUID,
) (identity.AvatarContent, error) {
	raw, ok := service.avatar[targetUserID]
	if !ok {
		return identity.AvatarContent{}, identity.ErrAvatarNotFound
	}
	return identity.AvatarContent{
		Body:          io.NopCloser(bytes.NewReader(raw)),
		ContentLength: int64(len(raw)),
		ContentType:   "image/png",
	}, nil
}

func sampleHTTPTestPNG(t *testing.T) []byte {
	t.Helper()
	img := image.NewNRGBA(image.Rect(0, 0, 16, 16))
	img.Set(1, 1, color.NRGBA{R: 16, G: 185, B: 129, A: 255})
	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		t.Fatalf("encode png: %v", err)
	}
	return buf.Bytes()
}

func TestAvatarRoutesUploadServeAndDelete(t *testing.T) {
	t.Parallel()

	base := &fakeIdentityService{}
	service := &fakeAvatarIdentityService{fakeIdentityService: base}
	handler := newAuthTestHandler(service, false)

	pngBytes := sampleHTTPTestPNG(t)
	var body bytes.Buffer
	writer := multipart.NewWriter(&body)
	part, err := writer.CreateFormFile("file", "avatar.png")
	if err != nil {
		t.Fatalf("create form file: %v", err)
	}
	_, _ = part.Write(pngBytes)
	_ = writer.Close()

	putReq := authenticatedRequest(http.MethodPut, "/api/v1/me/avatar", "")
	putReq.Body = io.NopCloser(&body)
	putReq.Header.Set("Content-Type", writer.FormDataContentType())
	putResp := httptest.NewRecorder()
	handler.ServeHTTP(putResp, putReq)
	if putResp.Code != http.StatusOK {
		t.Fatalf("PUT /api/v1/me/avatar status=%d body=%s", putResp.Code, putResp.Body.String())
	}
	var payload profileResponse
	if err := json.NewDecoder(putResp.Body).Decode(&payload); err != nil {
		t.Fatalf("decode upload response: %v", err)
	}
	if !strings.HasPrefix(payload.User.AvatarURL, "/api/v1/users/"+payload.User.ID.String()+"/avatar?v=") {
		t.Fatalf("unexpected avatar_url: %s", payload.User.AvatarURL)
	}

	getReq := authenticatedRequest(http.MethodGet, payload.User.AvatarURL, "")
	getResp := httptest.NewRecorder()
	handler.ServeHTTP(getResp, getReq)
	if getResp.Code != http.StatusOK {
		t.Fatalf("GET avatar status=%d body=%s", getResp.Code, getResp.Body.String())
	}
	if getResp.Header().Get("Content-Type") != "image/png" ||
		getResp.Header().Get("X-Content-Type-Options") != "nosniff" ||
		!bytes.Equal(getResp.Body.Bytes(), pngBytes) {
		t.Fatalf("unexpected GET avatar response headers/body")
	}

	delReq := authenticatedRequest(http.MethodDelete, "/api/v1/me/avatar", "")
	delResp := httptest.NewRecorder()
	handler.ServeHTTP(delResp, delReq)
	if delResp.Code != http.StatusOK {
		t.Fatalf("DELETE /api/v1/me/avatar status=%d body=%s", delResp.Code, delResp.Body.String())
	}

	missingReq := authenticatedRequest(http.MethodGet, "/api/v1/users/"+payload.User.ID.String()+"/avatar", "")
	missingResp := httptest.NewRecorder()
	handler.ServeHTTP(missingResp, missingReq)
	if missingResp.Code != http.StatusNotFound {
		t.Fatalf("expected 404 after delete, got %d", missingResp.Code)
	}
}
