// Tệp avatar.go xử lý tải lên, xóa và phân phát ảnh đại diện người dùng:
// kiểm tra định dạng ảnh thực tế (JPEG/PNG/WebP, tối đa 2 MiB), lưu trữ trên Backblaze B2
// và trả ảnh kèm chính sách bộ nhớ đệm riêng tư an toàn.
package httpapi

import (
	"errors"
	"io"
	"mime"
	"net/http"
	"strconv"

	"github.com/tutorhub-v2/core-api/internal/modules/identity"
)

const maximumAvatarMultipartBodyBytes = identity.MaximumAvatarBytes + 64*1024

// myAvatar điều hướng yêu cầu PUT (tải lên ảnh đại diện mới) và DELETE (xóa ảnh đại diện hiện tại).
func (handlers authHandlers) myAvatar(w http.ResponseWriter, r *http.Request) {
	if !handlers.available(w, r) {
		return
	}
	switch r.Method {
	case http.MethodPut:
		handlers.uploadMyAvatar(w, r)
	case http.MethodDelete:
		handlers.deleteMyAvatar(w, r)
	default:
		w.Header().Set("Allow", http.MethodPut+", "+http.MethodDelete)
		writeProblem(
			w,
			r,
			http.StatusMethodNotAllowed,
			"Method not allowed",
			"Profile avatars support PUT and DELETE requests.",
		)
	}
}

// uploadMyAvatar kiểm tra CSRF, đọc dữ liệu ảnh multipart và lưu ảnh đại diện mới của người dùng lên Backblaze B2.
func (handlers authHandlers) uploadMyAvatar(w http.ResponseWriter, r *http.Request) {
	sessionToken, ok := handlers.sessionToken(w, r)
	if !ok {
		return
	}
	principal, ok := handlers.csrfPrincipal(w, r, sessionToken)
	if !ok {
		return
	}
	avatarService, ok := handlers.identity.(identity.AvatarAPI)
	if !ok {
		writeCodedProblem(
			w,
			r,
			http.StatusServiceUnavailable,
			"avatar_storage_unavailable",
			"Avatar uploads unavailable",
			"Avatar uploads are not available in this environment.",
		)
		return
	}

	content, err := parseAvatarMultipartUpload(w, r)
	if err != nil {
		handlers.writeAvatarProblem(w, r, err)
		return
	}
	profile, err := avatarService.UploadAvatar(r.Context(), principal, content)
	if err != nil {
		handlers.writeAvatarProblem(w, r, err)
		return
	}
	setPrivateResponseHeaders(w)
	writeJSON(handlers.logger, w, http.StatusOK, profileResponse{User: profile})
}

// deleteMyAvatar xóa ảnh đại diện hiện tại khỏi hồ sơ người dùng và dọn đối tượng tương ứng trên kho B2.
func (handlers authHandlers) deleteMyAvatar(w http.ResponseWriter, r *http.Request) {
	sessionToken, ok := handlers.sessionToken(w, r)
	if !ok {
		return
	}
	principal, ok := handlers.csrfPrincipal(w, r, sessionToken)
	if !ok {
		return
	}
	avatarService, ok := handlers.identity.(identity.AvatarAPI)
	if !ok {
		writeCodedProblem(
			w,
			r,
			http.StatusServiceUnavailable,
			"avatar_storage_unavailable",
			"Avatar uploads unavailable",
			"Avatar uploads are not available in this environment.",
		)
		return
	}
	profile, err := avatarService.DeleteAvatar(r.Context(), principal)
	if err != nil {
		handlers.writeAvatarProblem(w, r, err)
		return
	}
	setPrivateResponseHeaders(w)
	writeJSON(handlers.logger, w, http.StatusOK, profileResponse{User: profile})
}

// userAvatar phân phát luồng byte ảnh đại diện của thành viên cho người xem đã đăng nhập cùng hệ thống.
func (handlers authHandlers) userAvatar(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		w.Header().Set("Allow", "GET, HEAD")
		writeProblem(
			w,
			r,
			http.StatusMethodNotAllowed,
			"Method not allowed",
			"User avatars support GET requests.",
		)
		return
	}
	if !handlers.available(w, r) {
		return
	}
	principal, ok := handlers.authenticatedPrincipal(w, r)
	if !ok {
		return
	}
	targetUserID, ok := parseResourceUUID(r.PathValue("user_id"))
	if !ok {
		writeCodedProblem(
			w,
			r,
			http.StatusNotFound,
			"avatar_not_found",
			"Avatar not found",
			"The requested profile avatar is not available.",
		)
		return
	}
	avatarService, ok := handlers.identity.(identity.AvatarAPI)
	if !ok {
		writeCodedProblem(
			w,
			r,
			http.StatusNotFound,
			"avatar_not_found",
			"Avatar not found",
			"The requested profile avatar is not available.",
		)
		return
	}
	content, err := avatarService.ReadUserAvatar(r.Context(), principal, targetUserID)
	if err != nil {
		handlers.writeAvatarProblem(w, r, err)
		return
	}
	defer func() { _ = content.Body.Close() }()

	header := w.Header()
	header.Set("Content-Type", content.ContentType)
	header.Set("Content-Length", strconv.FormatInt(content.ContentLength, 10))
	header.Set("Cache-Control", "private, max-age=3600")
	header.Set("Vary", "Cookie")
	header.Set("X-Content-Type-Options", "nosniff")
	header.Set("Content-Security-Policy", "default-src 'none'; img-src 'self'")
	w.WriteHeader(http.StatusOK)
	if r.Method == http.MethodHead {
		return
	}
	_, _ = io.CopyN(w, content.Body, content.ContentLength)
}

// parseAvatarMultipartUpload đọc và giới hạn chặt dung lượng tệp ảnh tải lên ở ngưỡng tối đa 2 MiB.
func parseAvatarMultipartUpload(w http.ResponseWriter, r *http.Request) ([]byte, error) {
	mediaType, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if err != nil || mediaType != "multipart/form-data" {
		return nil, identity.ErrInvalidProfile
	}
	r.Body = http.MaxBytesReader(w, r.Body, maximumAvatarMultipartBodyBytes)
	reader, err := r.MultipartReader()
	if err != nil {
		return nil, identity.ErrInvalidProfile
	}
	var content []byte
	fileSeen := false
	for {
		part, err := reader.NextPart()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			var maxBytes *http.MaxBytesError
			if errors.As(err, &maxBytes) {
				return nil, identity.ErrAvatarTooLarge
			}
			return nil, identity.ErrInvalidProfile
		}
		if part.FormName() != "file" || fileSeen {
			_ = part.Close()
			return nil, identity.ErrInvalidProfile
		}
		fileSeen = true
		raw, readErr := io.ReadAll(io.LimitReader(part, identity.MaximumAvatarBytes+1))
		_ = part.Close()
		if readErr != nil {
			var maxBytes *http.MaxBytesError
			if errors.As(readErr, &maxBytes) {
				return nil, identity.ErrAvatarTooLarge
			}
			return nil, identity.ErrInvalidProfile
		}
		if len(raw) > identity.MaximumAvatarBytes {
			return nil, identity.ErrAvatarTooLarge
		}
		content = raw
	}
	if !fileSeen || len(content) == 0 {
		return nil, identity.ErrInvalidProfile
	}
	return content, nil
}

// writeAvatarProblem chuẩn hóa phản hồi lỗi khi ảnh quá dung lượng, sai định dạng hoặc không tồn tại.
func (handlers authHandlers) writeAvatarProblem(w http.ResponseWriter, r *http.Request, err error) {
	switch {
	case errors.Is(err, identity.ErrAvatarNotFound):
		writeCodedProblem(
			w,
			r,
			http.StatusNotFound,
			"avatar_not_found",
			"Avatar not found",
			"The requested profile avatar is not available.",
		)
	case errors.Is(err, identity.ErrAvatarTooLarge):
		writeCodedProblem(
			w,
			r,
			http.StatusRequestEntityTooLarge,
			"avatar_too_large",
			"Avatar too large",
			"Profile avatars may be up to 2 MiB.",
		)
	case errors.Is(err, identity.ErrAvatarUnsupported):
		writeCodedProblem(
			w,
			r,
			http.StatusUnsupportedMediaType,
			"avatar_unsupported_media_type",
			"Avatar type not allowed",
			"Upload a valid PNG, JPEG or WebP raster image up to 4096x4096 pixels.",
		)
	case errors.Is(err, identity.ErrAvatarStorageUnavailable):
		writeCodedProblem(
			w,
			r,
			http.StatusServiceUnavailable,
			"avatar_storage_unavailable",
			"Avatar uploads unavailable",
			"Avatar storage is not available in this environment.",
		)
	default:
		handlers.writeIdentityProblem(w, r, err)
	}
}
