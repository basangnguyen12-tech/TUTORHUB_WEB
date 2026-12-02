package httpapi

import (
	"encoding/json"
	"net/http"
	"strconv"
	"unicode/utf8"

	"github.com/tutorhub-v2/core-api/internal/modules/lavie"
)

func (h lavieHandlers) intent(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	if h.service.AttachmentService == nil {
		return lavie.ErrStorageUnavailable
	}
	var body lavie.AttachmentIntentInput
	if err := lavieJSON(w, r, &body, 4096); err != nil {
		return err
	}
	v, err := h.service.CreateAttachmentIntent(r.Context(), a, body)
	if err == nil {
		writeJSON(h.auth.logger, w, http.StatusOK, v)
	}
	return err
}

func (h lavieHandlers) upload(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	if h.service.AttachmentService == nil {
		return lavie.ErrStorageUnavailable
	}
	id, err := lavieID(r, "attachment_id")
	if err != nil {
		return err
	}
	if err = h.service.UploadAttachmentBytes(r.Context(), a, id, http.MaxBytesReader(w, r.Body, 25<<20)); err == nil {
		w.WriteHeader(http.StatusNoContent)
	}
	return err
}

func (h lavieHandlers) finalize(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	if h.service.AttachmentService == nil {
		return lavie.ErrStorageUnavailable
	}
	id, err := lavieID(r, "attachment_id")
	if err != nil {
		return err
	}
	var body struct {
		lavie.AttachmentFinalizeInput
		ExtractedText json.RawMessage `json:"extracted_text"`
	}
	// Valid JSON may represent each byte of ASCII text as a six-byte Unicode escape.
	if err = lavieJSON(w, r, &body, 6*(200<<10)+4096); err != nil {
		return err
	}
	in := body.AttachmentFinalizeInput
	if len(body.ExtractedText) > 0 {
		// encoding/json silently replaces invalid UTF-8 in a decoded string.
		if !utf8.Valid(body.ExtractedText) || json.Unmarshal(body.ExtractedText, &in.ExtractedText) != nil || in.ExtractedText == nil {
			return &lavie.AttachmentError{Code: "invalid_extracted_text"}
		}
	}
	v, err := h.service.FinalizeAttachment(r.Context(), a, id, in)
	if err == nil {
		writeJSON(h.auth.logger, w, http.StatusOK, v)
	}
	return err
}

func (h lavieHandlers) download(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	if h.service.AttachmentService == nil {
		return lavie.ErrStorageUnavailable
	}
	id, err := lavieID(r, "attachment_id")
	if err != nil {
		return err
	}
	v, err := h.service.IssueAttachmentDownload(r.Context(), a, id)
	if err == nil {
		writeJSON(h.auth.logger, w, http.StatusOK, v)
	}
	return err
}

func (h lavieHandlers) content(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	if h.service.AttachmentService == nil {
		return lavie.ErrStorageUnavailable
	}
	id, err := lavieID(r, "attachment_id")
	if err != nil {
		return err
	}
	data, mediaType, err := h.service.AttachmentContent(r.Context(), a, id, r.URL.Query().Get("cap"))
	if err != nil {
		return err
	}
	w.Header().Set("Content-Type", mediaType)
	w.Header().Set("Content-Length", strconv.Itoa(len(data)))
	w.Header().Set("Content-Security-Policy", "sandbox")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Content-Disposition", "attachment")
	w.Header().Set("Cache-Control", "private, no-store")
	_, _ = w.Write(data)
	return nil
}
