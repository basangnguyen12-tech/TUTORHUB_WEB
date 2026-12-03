package conversation

import (
	"testing"

	"github.com/google/uuid"
)

func TestLavieShareFingerprintAndOrdinaryMessageBoundary(t *testing.T) {
	if validMessageEmbedInput(MessageEmbedInput{Kind: embedKindLavieShare}) {
		t.Fatal("ordinary message endpoint accepted a share marker without a server source")
	}
	base := LavieShareInput{
		ConversationID: uuid.New(), ClientMessageID: uuid.New(), Note: "question@example.test",
		Turn: &LavieShareTurn{ThreadID: uuid.New(), AssistantMessageID: uuid.New()},
	}
	fingerprint := func(in LavieShareInput) [32]byte {
		return sendRequestFingerprint(SendMessageInput{Embed: &MessageEmbedInput{
			Kind: embedKindLavieShare, lavieShare: &lavieShareSend{input: in},
		}})
	}
	for name, update := range map[string]func(*LavieShareInput){
		"destination":   func(in *LavieShareInput) { in.ConversationID = uuid.New() },
		"redacted note": func(in *LavieShareInput) { in.Note = "other@example.test" },
		"pin":           func(in *LavieShareInput) { in.PinOnCreate = true },
		"turn": func(in *LavieShareInput) {
			in.Turn = &LavieShareTurn{ThreadID: in.Turn.ThreadID, AssistantMessageID: uuid.New()}
		},
		"artifact": func(in *LavieShareInput) {
			in.Artifact = &LavieShareArtifact{ThreadID: in.Turn.ThreadID, ArtifactID: uuid.New(), Version: 1}
			in.Turn = nil
		},
	} {
		changed := base
		update(&changed)
		if fingerprint(base) == fingerprint(changed) {
			t.Errorf("%s did not bind fingerprint", name)
		}
	}
}
