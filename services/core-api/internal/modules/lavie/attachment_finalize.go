package lavie

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"strings"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/tutorhub-v2/core-api/internal/platform/objectstorage"
)

type verifiedAttachment struct {
	width, height, pages *int
	text                 *string
}

func (s *AttachmentService) FinalizeAttachment(ctx context.Context, a Actor, id uuid.UUID, in AttachmentFinalizeInput) (Attachment, error) {
	var row attachmentRow
	err := s.withRow(ctx, a, id, true, false, func(_ context.Context, _ pgx.Tx, r attachmentRow) error {
		row = r
		return finalizeState(r, in)
	})
	if err != nil {
		return Attachment{}, err
	}
	if row.Status == "ready" {
		return row.Attachment, nil
	}
	if in.PageCount != nil && (*in.PageCount < 1 || *in.PageCount > 50) {
		return Attachment{}, attachmentFailure("page_limit_exceeded")
	}
	if in.ExtractedText != nil && (!utf8.ValidString(*in.ExtractedText) || len(*in.ExtractedText) > attachmentTextLimit || strings.IndexByte(*in.ExtractedText, 0) >= 0) {
		return Attachment{}, attachmentFailure("invalid_extracted_text")
	}
	if in.StorageVersionID != "" && (row.backend != "b2" || !validText(in.StorageVersionID, 1024) || strings.ContainsAny(in.StorageVersionID, "\r\n")) {
		return Attachment{}, ErrInvalid
	}
	if (row.Kind == "document" || row.Kind == "spreadsheet") && (in.ExtractedText == nil || strings.TrimSpace(*in.ExtractedText) == "") {
		return Attachment{}, attachmentFailure("invalid_extracted_text")
	}
	if row.Kind != "pdf" && in.PageCount != nil {
		return Attachment{}, ErrInvalid
	}
	data, version, err := s.pendingBytes(ctx, row, in.StorageVersionID)
	var verified verifiedAttachment
	if err == nil {
		verified, err = verifyAttachment(row, data, in)
	}
	var rejection *AttachmentError
	if err != nil && !errors.As(err, &rejection) {
		return Attachment{}, err
	}
	var out Attachment
	// No storage I/O is performed under database locks. The immutable
	// version selected above (or write-once local bytes) is published by CAS.
	err = s.withRow(ctx, a, id, false, true, func(ctx context.Context, tx pgx.Tx, latest attachmentRow) error {
		if err := finalizeState(latest, in); err != nil {
			return err
		}
		if latest.Status == "ready" {
			out = latest.Attachment
			rejection = nil
			return nil
		}
		if rejection != nil {
			_, err := tx.Exec(ctx, `UPDATE tutorhub.lavie_attachments SET status='rejected',rejection_reason=$4,inline_bytes=NULL,storage_version_id=NULLIF($5,''),version=version+1,updated_at=now() WHERE `+owner+" AND id=$3", a.Tenant, a.User, id, rejection.Code, version)
			return err
		}
		r, e := scanAttachmentRow(tx.QueryRow(ctx, `UPDATE tutorhub.lavie_attachments SET status='ready',width_px=$4,height_px=$5,page_count=$6,extracted_text=$7,
storage_version_id=NULLIF($8,''),version=version+1,updated_at=now() WHERE `+owner+" AND id=$3 RETURNING "+attachmentColumns+",NULL::bytea",
			a.Tenant, a.User, id, verified.width, verified.height, verified.pages, verified.text, version))
		out = r.Attachment
		return e
	})
	if err != nil {
		return Attachment{}, err
	}
	if rejection != nil {
		return Attachment{}, rejection
	}
	return out, nil
}

func finalizeState(r attachmentRow, in AttachmentFinalizeInput) error {
	if in.ExpectedVersion < 1 {
		return ErrInvalid
	}
	if r.Status == "rejected" {
		return attachmentFailure(r.rejection)
	}
	if r.Status == "ready" && (in.ExpectedVersion == r.Version || in.ExpectedVersion == r.Version-1) && (in.StorageVersionID == "" || in.StorageVersionID == r.objectVersion) {
		return nil
	}
	if in.ExpectedVersion != r.Version {
		return ErrConflict
	}
	return pendingAttachment(r)
}

func (s *AttachmentService) pendingBytes(ctx context.Context, r attachmentRow, requested string) ([]byte, string, error) {
	if r.backend == "inline_dev" {
		if r.data == nil {
			return nil, "", ErrConflict
		}
		return r.data, "", nil
	}
	var m objectstorage.Metadata
	var err error
	if requested == "" {
		m, err = s.objects.Head(ctx, r.key)
	} else {
		m, err = s.objects.HeadVersion(ctx, r.key, requested)
	}
	if errors.Is(err, objectstorage.ErrObjectNotFound) {
		return nil, "", ErrConflict
	}
	if err != nil || m.VersionID == "" || requested != "" && requested != m.VersionID {
		return nil, "", ErrStorageUnavailable
	}
	if m.ContentLength != r.SizeBytes {
		return nil, m.VersionID, attachmentFailure("checksum_mismatch")
	}
	if m.ContentType != r.MediaType {
		return nil, m.VersionID, attachmentFailure("unsupported_media_type")
	}
	data, err := s.objectBytes(ctx, r, m.VersionID)
	return data, m.VersionID, err
}

func (s *AttachmentService) objectBytes(ctx context.Context, r attachmentRow, version string) ([]byte, error) {
	obj, err := s.objects.GetVersion(ctx, r.key, version)
	if err != nil || obj.Body == nil {
		return nil, ErrStorageUnavailable
	}
	defer obj.Body.Close()
	if obj.VersionID != version || version == "" {
		return nil, ErrStorageUnavailable
	}
	if obj.ContentType != r.MediaType {
		return nil, attachmentFailure("unsupported_media_type")
	}
	if obj.ContentLength != r.SizeBytes {
		return nil, attachmentFailure("checksum_mismatch")
	}
	data, err := readAttachment(obj.Body, r.SizeBytes)
	var rejection *AttachmentError
	if err != nil && !errors.As(err, &rejection) {
		return nil, ErrStorageUnavailable
	}
	return data, err
}

func (s *AttachmentService) ReadImage(ctx context.Context, a Actor, id uuid.UUID) ([]byte, error) {
	var r attachmentRow
	err := s.withRow(ctx, a, id, true, false, func(_ context.Context, _ pgx.Tx, row attachmentRow) error {
		if row.Status != "attached" || row.Kind != "image" && row.Kind != "pdf_page_image" {
			return ErrMissing
		}
		r = row
		return nil
	})
	if err != nil {
		return nil, err
	}
	data := r.data
	if r.backend == "b2" {
		data, err = s.objectBytes(ctx, r, r.objectVersion)
		if err != nil {
			return nil, err
		}
	}
	if !attachmentDigestMatches(r, data) {
		return nil, attachmentFailure("checksum_mismatch")
	}
	return data, nil
}

func attachmentDigestMatches(r attachmentRow, data []byte) bool {
	sum := sha256.Sum256(data)
	return int64(len(data)) == r.SizeBytes && hex.EncodeToString(sum[:]) == r.digest
}

func verifyAttachment(r attachmentRow, data []byte, in AttachmentFinalizeInput) (v verifiedAttachment, err error) {
	if !attachmentDigestMatches(r, data) {
		return v, attachmentFailure("checksum_mismatch")
	}
	switch r.Kind {
	case "image", "pdf_page_image":
		w, h, e := verifyImage(data, r.MediaType)
		if e != nil {
			return v, e
		}
		v.width, v.height = &w, &h
	case "pdf":
		n, e := verifyPDF(data, r, in.PageCount)
		if e != nil {
			return v, e
		}
		v.pages, v.text = &n, in.ExtractedText
	case "document", "spreadsheet":
		if !bytes.HasPrefix(data, []byte("PK\x03\x04")) {
			return v, attachmentFailure("unsupported_media_type")
		}
		v.text = in.ExtractedText
	case "text", "code":
		if !utf8.Valid(data) || bytes.IndexByte(data, 0) >= 0 {
			return v, attachmentFailure("unsupported_media_type")
		}
		v.text = in.ExtractedText
		if v.text == nil {
			end := min(len(data), attachmentTextLimit)
			for end < len(data) && !utf8.RuneStart(data[end]) {
				end--
			}
			text := string(data[:end])
			v.text = &text
		}
	default:
		return v, attachmentFailure("unsupported_media_type")
	}
	return v, nil
}
