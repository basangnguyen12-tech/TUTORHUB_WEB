package httpapi

import (
	"encoding/json"
	"net/http"
	"net/url"
	"strconv"

	"github.com/tutorhub-v2/core-api/internal/modules/lavie"
)

// The strict decoder rejects duplicate keys (including nested payloads), invalid
// UTF-8 and unknown fields. Allow for escaped JSON before domain size checks.
func learningBody(w http.ResponseWriter, r *http.Request, out any) error {
	if decodeJSONBody(w, r, out, 64<<10, validateLearningBody) != nil {
		return lavie.ErrInvalid
	}
	return nil
}

func validateLearningBody(raw []byte) error {
	if err := validateUTF8Object(raw); err != nil {
		return err
	}
	// None of the optional fields accept explicit null. Go pointer fields
	// otherwise conflate it with omission, including on partial edits.
	var fields map[string]json.RawMessage
	if err := json.Unmarshal(raw, &fields); err != nil {
		return err
	}
	for _, field := range fields {
		if string(field) == "null" {
			return lavie.ErrInvalid
		}
	}
	return nil
}

func mistakeFilter(r *http.Request) (lavie.MistakeFilter, error) {
	f := lavie.MistakeFilter{Limit: 20}
	q, err := url.ParseQuery(r.URL.RawQuery)
	if err != nil {
		return f, lavie.ErrInvalid
	}
	for k, v := range q {
		if len(v) != 1 {
			return f, lavie.ErrInvalid
		}
		switch k {
		case "due_only", "archived":
			if v[0] != "true" && v[0] != "false" {
				return f, lavie.ErrInvalid
			}
			if k == "due_only" {
				f.DueOnly = v[0] == "true"
			} else {
				f.Archived = v[0] == "true"
			}
		case "subject":
			f.Subject = v[0]
		case "cursor":
			f.Cursor = v[0]
		case "limit":
			f.Limit, err = strconv.Atoi(v[0])
			if err != nil || f.Limit < 1 || f.Limit > 100 {
				return f, lavie.ErrInvalid
			}
		default:
			return f, lavie.ErrInvalid
		}
	}
	return f, nil
}

func (h lavieHandlers) listMemories(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	result, err := h.service.ListMemories(r.Context(), a)
	if err != nil {
		return err
	}
	writeJSON(h.auth.logger, w, http.StatusOK, result)
	return nil
}

func (h lavieHandlers) createMemory(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	var in lavie.MemoryInput
	if learningBody(w, r, &in) != nil {
		return lavie.ErrInvalid
	}
	result, err := h.service.CreateMemory(r.Context(), a, in)
	if err != nil {
		return err
	}
	writeJSON(h.auth.logger, w, http.StatusCreated, result)
	return nil
}

func (h lavieHandlers) updateMemoryPreferences(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	version, ok := lavieVersion(r)
	if !ok {
		return lavie.ErrInvalid
	}

	var in struct {
		Enabled *bool `json:"enabled"`
	}
	if learningBody(w, r, &in) != nil || in.Enabled == nil {
		return lavie.ErrInvalid
	}
	result, err := h.service.SetMemoryPreferences(r.Context(), a, version, *in.Enabled)
	if err != nil {
		return err
	}
	writeJSON(h.auth.logger, w, http.StatusOK, result)
	return nil
}

func (h lavieHandlers) updateMemory(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	id, err := lavieID(r, "memory_id")
	if err != nil {
		return err
	}
	version, ok := lavieVersion(r)
	if !ok {
		return lavie.ErrInvalid
	}

	var in lavie.MemoryPatch
	if learningBody(w, r, &in) != nil {
		return lavie.ErrInvalid
	}
	result, err := h.service.UpdateMemory(r.Context(), a, id, version, in)
	if err != nil {
		return err
	}
	writeJSON(h.auth.logger, w, http.StatusOK, result)
	return nil
}

func (h lavieHandlers) hideMemory(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	id, err := lavieID(r, "memory_id")
	if err != nil {
		return err
	}

	if err = h.service.DeleteMemory(r.Context(), a, id); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (h lavieHandlers) clearMemories(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	result, err := h.service.ClearMemories(r.Context(), a)
	if err != nil {
		return err
	}
	writeJSON(h.auth.logger, w, http.StatusOK, map[string]int64{"cleared_count": result})
	return nil
}

func (h lavieHandlers) listMistakes(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	filter, err := mistakeFilter(r)
	if err != nil {
		return err
	}

	result, err := h.service.ListMistakes(r.Context(), a, filter)
	if err != nil {
		return err
	}
	writeJSON(h.auth.logger, w, http.StatusOK, result)
	return nil
}

func (h lavieHandlers) createMistake(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	var in lavie.MistakeInput
	if learningBody(w, r, &in) != nil {
		return lavie.ErrInvalid
	}
	result, err := h.service.CreateMistake(r.Context(), a, in)
	if err != nil {
		return err
	}
	writeJSON(h.auth.logger, w, http.StatusCreated, result)
	return nil
}

func (h lavieHandlers) reviewMistake(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	id, err := lavieID(r, "mistake_id")
	if err != nil {
		return err
	}

	var in struct {
		Outcome string `json:"outcome"`
	}
	if learningBody(w, r, &in) != nil {
		return lavie.ErrInvalid
	}
	result, err := h.service.ReviewMistake(r.Context(), a, id, in.Outcome)
	if err != nil {
		return err
	}
	writeJSON(h.auth.logger, w, http.StatusOK, result)
	return nil
}

func (h lavieHandlers) updateMistake(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	id, err := lavieID(r, "mistake_id")
	if err != nil {
		return err
	}
	version, ok := lavieVersion(r)
	if !ok {
		return lavie.ErrInvalid
	}

	var in struct {
		Archived *bool `json:"archived"`
	}
	if learningBody(w, r, &in) != nil || in.Archived == nil {
		return lavie.ErrInvalid
	}
	result, err := h.service.ArchiveMistake(r.Context(), a, id, version, *in.Archived)
	if err != nil {
		return err
	}
	writeJSON(h.auth.logger, w, http.StatusOK, result)
	return nil
}

func (h lavieHandlers) hideMistake(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	id, err := lavieID(r, "mistake_id")
	if err != nil {
		return err
	}

	if err = h.service.DeleteMistake(r.Context(), a, id); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (h lavieHandlers) confirmAction(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	id, err := lavieID(r, "proposal_id")
	if err != nil {
		return err
	}

	var in lavie.ConfirmActionInput
	if r.ContentLength != 0 && learningBody(w, r, &in) != nil {
		return lavie.ErrInvalid
	}
	result, err := h.service.ConfirmAction(r.Context(), a, id, in)
	if err != nil {
		return err
	}
	writeJSON(h.auth.logger, w, http.StatusOK, result)
	return nil
}

func (h lavieHandlers) dismissAction(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	id, err := lavieID(r, "proposal_id")
	if err != nil {
		return err
	}

	result, err := h.service.DismissAction(r.Context(), a, id)
	if err != nil {
		return err
	}
	writeJSON(h.auth.logger, w, http.StatusOK, result)
	return nil
}
