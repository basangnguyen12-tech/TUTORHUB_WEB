package httpapi

import (
	"net/http"
	"strconv"

	"github.com/tutorhub-v2/core-api/internal/modules/lavie"
)

func (h lavieHandlers) toolResult(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	id, err := lavieID(r, "assistant_message_id")
	if err != nil {
		return err
	}
	var body lavie.ToolResult
	if err = decodeJSONBody(w, r, &body, 6*(65536+16384)+4096, validateUTF8Object); err != nil {
		return lavie.ErrInvalid
	}
	if err = h.service.SubmitToolResult(r.Context(), a, id, body); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (h lavieHandlers) imageDownload(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	id, err := lavieID(r, "image_id")
	if err != nil {
		return err
	}
	capability, err := h.service.IssueImageDownload(r.Context(), a, id, r.URL.Query().Get("disposition"))
	if err == nil {
		writeJSON(h.auth.logger, w, http.StatusOK, capability)
	}
	return err
}

func (h lavieHandlers) imageContent(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	id, err := lavieID(r, "image_id")
	if err != nil {
		return err
	}
	q := r.URL.Query()
	disposition := q.Get("disposition")
	if disposition == "" {
		disposition = "inline"
	}
	body, err := h.service.ImageContent(r.Context(), a, id, q.Get("cap"), disposition)
	if err != nil {
		return err
	}
	w.Header().Set("Content-Type", "image/png")
	w.Header().Set("Content-Length", strconv.Itoa(len(body)))
	w.Header().Set("Content-Disposition", disposition)
	w.Header().Set("Content-Security-Policy", "sandbox")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Cache-Control", "private, no-store")
	_, err = w.Write(body)
	return err
}
