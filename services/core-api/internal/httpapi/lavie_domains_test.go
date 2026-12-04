package httpapi

import (
	"context"
	"testing"

	"github.com/google/uuid"
	"github.com/tutorhub-v2/core-api/internal/modules/conversation"
)

type lavieBoardFixture struct{ conversation.ServiceAPI }

func (lavieBoardFixture) ListPins(context.Context, conversation.AccessContext, uuid.UUID) (conversation.ConversationPins, error) {
	return conversation.ConversationPins{Items: []conversation.PinnedMessage{
		{Kind: conversation.MessageContentPoll, Excerpt: "closed poll"},
		{Kind: conversation.MessageContentText, Excerpt: "notice"},
	}}, nil
}

func (lavieBoardFixture) ListPolls(_ context.Context, _ conversation.AccessContext, _ uuid.UUID, in conversation.ListPollsInput) (conversation.ConversationPollsPage, error) {
	p := conversation.PollEmbed{Available: true, State: conversation.PollStateOpen, Question: "pick", Options: []conversation.PollOption{{Label: "A"}, {Label: "B"}}, Tally: conversation.PollTally{Voters: 8, Mine: []int{1}, Counts: []int{3, 5}}}
	if in.Cursor == "" {
		closed := p
		closed.State = conversation.PollStateClosed
		return conversation.ConversationPollsPage{Items: []conversation.ConversationPollItem{{Poll: closed}, {Poll: p}}, NextCursor: "next"}, nil
	}
	p.Tally.Visible = true
	page := conversation.ConversationPollsPage{}
	for range 11 {
		page.Items = append(page.Items, conversation.ConversationPollItem{Poll: p})
	}
	return page, nil
}

func TestLavieBoardRespectsViewerProjection(t *testing.T) {
	d := lavieDomains{chats: lavieBoardFixture{}}
	items, err := d.boardItems(t.Context(), conversation.AccessContext{}, uuid.New())
	if err != nil || len(items) != 11 || items[0].Content != "notice" || items[1].TotalVotes != nil || len(items[1].Options) != 2 || items[2].TotalVotes == nil || *items[2].TotalVotes != 8 {
		t.Fatalf("unexpected board projection: %+v %v", items, err)
	}
}
