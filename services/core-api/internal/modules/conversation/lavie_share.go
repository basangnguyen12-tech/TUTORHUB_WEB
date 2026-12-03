package conversation

import (
	"context"
	"encoding/json"
	"errors"
	"unicode/utf8"

	"github.com/google/uuid"
)

const embedKindLavieShare EmbedKind = "lavie_share"

type LavieShareTurn struct {
	ThreadID           uuid.UUID `json:"thread_id"`
	AssistantMessageID uuid.UUID `json:"assistant_message_id"`
}

type LavieShareArtifact struct {
	ThreadID   uuid.UUID `json:"thread_id"`
	ArtifactID uuid.UUID `json:"artifact_id"`
	Version    int       `json:"version"`
}

type LavieShareInput struct {
	ConversationID  uuid.UUID           `json:"conversation_id"`
	ClientMessageID uuid.UUID           `json:"client_message_id"`
	PinOnCreate     bool                `json:"pin_on_create,omitempty"`
	Note            string              `json:"note,omitempty"`
	Turn            *LavieShareTurn     `json:"turn,omitempty"`
	Artifact        *LavieShareArtifact `json:"artifact,omitempty"`
}

type LavieMessageShareSummary struct {
	ShareKind       string     `json:"share_kind"`
	Title           string     `json:"title"`
	StudentNote     string     `json:"student_note"`
	ClassID         *uuid.UUID `json:"class_id,omitempty"`
	ArtifactType    *string    `json:"artifact_type,omitempty"`
	ArtifactVersion *int       `json:"artifact_version,omitempty"`
}

type LavieMessageShareDetail struct {
	LavieMessageShareSummary
	Mode             *string `json:"mode,omitempty"`
	QuestionText     *string `json:"question_text,omitempty"`
	AnswerText       *string `json:"answer_text,omitempty"`
	ArtifactKey      *string `json:"artifact_key,omitempty"`
	ArtifactLanguage *string `json:"artifact_language,omitempty"`
	ArtifactContent  *string `json:"artifact_content,omitempty"`
	ArtifactSHA256   *string `json:"artifact_sha256,omitempty"`
}

type LavieShareAPI interface {
	CreateLavieShare(context.Context, AccessContext, LavieShareInput, []string) (MessageMutationResult, error)
	GetLavieShare(context.Context, AccessContext, uuid.UUID) (LavieMessageShareDetail, error)
}

// Only the Lavie endpoint can construct a share send. The ordinary message
// endpoint cannot supply a snapshot, a share source, or an embed of this kind.
type lavieShareSend struct {
	input         LavieShareInput
	privateValues []string
}

func (s *Service) CreateLavieShare(ctx context.Context, access AccessContext, input LavieShareInput, privateValues []string) (MessageMutationResult, error) {
	if (input.Turn == nil) == (input.Artifact == nil) || !utf8.ValidString(input.Note) || utf8.RuneCountInString(input.Note) > 500 {
		return MessageMutationResult{}, ErrInvalidInput
	}
	if t := input.Turn; t != nil && (t.ThreadID == uuid.Nil || t.AssistantMessageID == uuid.Nil) {
		return MessageMutationResult{}, ErrInvalidInput
	}
	if a := input.Artifact; a != nil && (a.ThreadID == uuid.Nil || a.ArtifactID == uuid.Nil || a.Version < 1 || a.Version > 2147483647) {
		return MessageMutationResult{}, ErrInvalidInput
	}
	result, err := s.SendMessage(ctx, access, input.ConversationID, SendMessageInput{
		ClientMessageID: input.ClientMessageID,
		Embed:           &MessageEmbedInput{Kind: embedKindLavieShare, lavieShare: &lavieShareSend{input: input, privateValues: privateValues}},
	})
	if err == nil && result.Message.State != MessageStateActive {
		return MessageMutationResult{}, ErrMessageNotFound
	}
	return result, err
}

func (s *lavieShareSend) fingerprintPayload() []byte {
	// LavieShareInput contains only strings, booleans, integers and UUIDs.
	data, _ := json.Marshal(s.input)
	return append([]byte("\x00embed:lavie_share\x00"), data...)
}

func (s *Service) GetLavieShare(ctx context.Context, access AccessContext, messageID uuid.UUID) (LavieMessageShareDetail, error) {
	var detail LavieMessageShareDetail
	if !validAccess(access) || messageID == uuid.Nil {
		return detail, ErrMessageNotFound
	}
	repository, ok := s.repository.(interface {
		lavieShareConversation(context.Context, uuid.UUID, uuid.UUID) (uuid.UUID, error)
	})
	if !ok {
		return detail, ErrMessageNotFound
	}
	conversationID, err := repository.lavieShareConversation(ctx, access.TenantID, messageID)
	if err != nil {
		return detail, err
	}
	_, err = s.GetMessageContext(ctx, access, conversationID, messageID, MessageContextInput{lavieShareDetail: &detail})
	if errors.Is(err, ErrNotFound) || errors.Is(err, ErrAccessDenied) {
		return LavieMessageShareDetail{}, ErrMessageNotFound
	}
	if err != nil {
		return LavieMessageShareDetail{}, err
	}
	return detail, nil
}
