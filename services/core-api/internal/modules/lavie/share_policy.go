package lavie

import (
	"context"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
)

func (s *Service) AuthorizeShare(ctx context.Context, a Actor) error {
	return s.scoped(ctx, a, target{}, func(context.Context, pgx.Tx, string) error { return nil })
}

func (s *Service) PrepareShareNote(ctx context.Context, a Actor, note string) (string, error) {
	if err := s.AuthorizeShare(ctx, a); err != nil {
		return "", err
	}
	if !validClassText(note, 2048) || utf8.RuneCountInString(note) > 500 {
		return "", ErrInvalid
	}
	clean := ScrubShareText(note, a.PrivateValues)
	if len(clean) > 2048 {
		return "", ErrInvalid
	}
	if clean != "" {
		ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
		defer cancel()
		result, err := s.checkInput(ctx, clean, a.PrivateValues, nil)
		if err != nil {
			return "", ErrUnavailable
		}
		if result.Blocked {
			return "", ErrForbidden
		}
	}
	return clean, nil
}

// ScrubShareText applies the same profile and contact-data redaction as the
// provider boundary before a private turn is copied to a conversation.
func ScrubShareText(text string, private []string) string {
	return newScrubber(private).clean(text)
}
