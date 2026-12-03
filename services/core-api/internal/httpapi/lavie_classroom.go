package httpapi

import (
	"errors"
	"net/http"
	"strconv"

	"github.com/tutorhub-v2/core-api/internal/modules/conversation"
	"github.com/tutorhub-v2/core-api/internal/modules/lavie"
	"github.com/tutorhub-v2/core-api/internal/policy"
)

func lavieVersion(r *http.Request) (int64, bool) {
	values := r.Header.Values("If-Match")
	if len(values) != 1 {
		return 0, false
	}
	raw := values[0]
	if len(raw) < 3 || raw[0] != '"' || raw[len(raw)-1] != '"' {
		return 0, false
	}
	version, err := strconv.ParseInt(raw[1:len(raw)-1], 10, 64)
	return version, err == nil && version > 0
}

func (h lavieHandlers) classes(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	items, err := h.service.ListClasses(r.Context(), a)
	if err == nil {
		writeJSON(h.auth.logger, w, http.StatusOK, struct {
			Items []lavie.Classroom `json:"items"`
		}{items})
	}
	return err
}

func (h lavieHandlers) classPolicy(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	classID, err := lavieID(r, "class_id")
	if err != nil {
		return err
	}
	p, err := h.service.ClassPolicy(r.Context(), a, classID)
	if err == nil {
		w.Header().Set("ETag", strconv.Quote(strconv.FormatInt(p.Version, 10)))
		writeJSON(h.auth.logger, w, http.StatusOK, p)
	}
	return err
}

func (h lavieHandlers) updateClassPolicy(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	classID, err := lavieID(r, "class_id")
	if err != nil {
		return err
	}
	version, ok := lavieVersion(r)
	if !ok {
		return lavie.ErrInvalid
	}
	var input lavie.ClassPolicyInput
	if err := decodeJSONBody(w, r, &input, 16<<10, validateUTF8Object); err != nil {
		return lavie.ErrInvalid
	}
	p, err := h.service.UpdateClassPolicy(r.Context(), a, classID, version, input)
	if err == nil {
		w.Header().Set("ETag", strconv.Quote(strconv.FormatInt(p.Version, 10)))
		writeJSON(h.auth.logger, w, http.StatusOK, p)
	}
	return err
}

func (h lavieHandlers) classDocuments(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	classID, err := lavieID(r, "class_id")
	if err != nil {
		return err
	}
	items, err := h.service.ListClassDocuments(r.Context(), a, classID)
	if err == nil {
		writeJSON(h.auth.logger, w, http.StatusOK, struct {
			Items []lavie.ClassDocument `json:"items"`
		}{items})
	}
	return err
}

func (h lavieHandlers) classView(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	classID, err := lavieID(r, "class_id")
	if err != nil {
		return err
	}
	fileID, err := lavieID(r, "file_id")
	if err != nil {
		return err
	}
	v, err := h.service.IssueClassDocumentView(r.Context(), a, classID, fileID)
	if err == nil {
		writeJSON(h.auth.logger, w, http.StatusOK, v)
	}
	return err
}

func (h lavieHandlers) putClassPages(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	classID, err := lavieID(r, "class_id")
	if err != nil {
		return err
	}
	fileID, err := lavieID(r, "file_id")
	if err != nil {
		return err
	}
	var pages []lavie.ClassDocumentPage
	if err := decodeJSONBody(w, r, &pages, 6*(600<<10)+(16<<10), validateUTF8Array); err != nil {
		return lavie.ErrInvalid
	}
	if err := h.service.PutClassDocumentPages(r.Context(), a, classID, fileID, pages); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func lavieConversationAccess(a lavie.Actor) conversation.AccessContext {
	return conversation.AccessContext{TenantID: a.Tenant, ActorID: a.User, MembershipActive: true,
		OrganizationRoles: []policy.OrganizationRole{policy.OrganizationRole(a.OrganizationRole)}}
}

func (h lavieHandlers) createShare(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	if h.shares == nil {
		return lavie.ErrUnavailable
	}
	var input conversation.LavieShareInput
	if err := decodeJSONBody(w, r, &input, 8<<10, validateUTF8Object); err != nil {
		return lavie.ErrInvalid
	}
	if _, err := h.service.PrepareShareNote(r.Context(), a, input.Note); err != nil {
		return err
	}
	result, err := h.shares.CreateLavieShare(r.Context(), lavieConversationAccess(a), input, a.PrivateValues)
	if err != nil {
		if errors.Is(err, conversation.ErrInvalidInput) {
			return lavie.ErrInvalid
		}
		if errors.Is(err, conversation.ErrAccessDenied) || errors.Is(err, conversation.ErrNotFound) || errors.Is(err, conversation.ErrMessageNotFound) {
			return lavie.ErrMissing
		}
		(conversationHandlers{logger: h.auth.logger}).writeProblem(w, r, err)
		return nil
	}
	status := http.StatusOK
	if result.Created {
		status = http.StatusCreated
	}
	writeJSON(h.auth.logger, w, status, result.Message)
	return nil
}

func (h lavieHandlers) share(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	id, err := lavieID(r, "message_id")
	if err != nil {
		return err
	}
	if h.shares == nil {
		return lavie.ErrUnavailable
	}
	v, err := h.shares.GetLavieShare(r.Context(), lavieConversationAccess(a), id)
	if errors.Is(err, conversation.ErrAccessDenied) || errors.Is(err, conversation.ErrNotFound) || errors.Is(err, conversation.ErrMessageNotFound) {
		return lavie.ErrMissing
	}
	if err != nil {
		return err
	}
	if err := h.service.AuthorizeShare(r.Context(), a); err != nil {
		return err
	}
	writeJSON(h.auth.logger, w, http.StatusOK, v)
	return nil
}
