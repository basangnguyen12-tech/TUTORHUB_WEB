package lavie

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/tutorhub-v2/core-api/internal/modules/content"
)

func (s *Service) IssueClassDocumentView(ctx context.Context, a Actor, classID, fileID uuid.UUID) (content.RoomDocumentViewCapability, error) {
	var document content.RoomViewTarget
	err := s.scoped(ctx, a, target{class: &classID}, func(ctx context.Context, tx pgx.Tx, role string) error {
		if _, err := classroomAt(ctx, tx, a, role, classID); err != nil {
			return err
		}
		return tx.QueryRow(ctx, `SELECT object_key, storage_version_id, stored_media_type, stored_size_bytes,
			stored_checksum_sha256, page_count, first_page_aspect, active_content
			FROM tutorhub.content_files f WHERE `+readyClassPDF+` AND f.id=$3
			AND page_count IS NOT NULL AND first_page_aspect IS NOT NULL`,
			a.Tenant, classID, fileID).Scan(&document.ObjectKey, &document.VersionID, &document.MediaType,
			&document.ContentLengthBytes, &document.SHA256, &document.PageCount, &document.FirstPageAspect, &document.ActiveContent)
	})
	if err != nil {
		return content.RoomDocumentViewCapability{}, err
	}
	if s.AttachmentService == nil || s.objects == nil {
		return content.RoomDocumentViewCapability{}, ErrStorageUnavailable
	}
	view, err := content.PresignDocumentView(ctx, s.objects, document, time.Now().UTC())
	if err != nil {
		return content.RoomDocumentViewCapability{}, ErrStorageUnavailable
	}
	return view, nil
}
