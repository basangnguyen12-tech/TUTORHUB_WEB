package lavie

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"io"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/tutorhub-v2/core-api/internal/platform/objectstorage"
	"github.com/tutorhub-v2/core-api/internal/policy"
)

type ImageMetadata struct {
	ImageID     uuid.UUID `json:"image_id"`
	AspectRatio string    `json:"aspect_ratio"`
	MediaType   string    `json:"media_type"`
	Width       int       `json:"width_px"`
	Height      int       `json:"height_px"`
	Size        int       `json:"size_bytes"`
	SHA256      string    `json:"sha256"`
	AIGenerated bool      `json:"ai_generated"`
}

type GeneratedImage struct {
	ImageMetadata
	MessageOffset int `json:"message_offset"`
}

func imageReference(id uuid.UUID) string { return "\n[[image:" + id.String() + "]]\n" }

func imageStarted(emit Emit, id uuid.UUID, ratio string) error {
	return emit("image.started", map[string]any{"image_id": id, "aspect_ratio": ratio})
}

func (s *Service) generateImage(ctx context.Context, a Actor, r pendingRun, o *outcome, emit Emit, opened *bool) error {
	if !s.AttachmentService.available() {
		return ErrStorageUnavailable
	}
	if s.imageProvider == nil {
		return ErrProviderUnavailable
	}
	prompt := newScrubber(append(append([]string{}, a.PrivateValues...), a.User.String(), a.Tenant.String())).clean(r.User.Content)
	if strings.TrimSpace(prompt) == "" {
		return ErrInvalid
	}
	v, err := s.check(ctx, prompt, a.PrivateValues)
	if err != nil {
		return err
	}
	// User instructions and the age-appropriate profile are the only provider
	// inputs. Neither attachment text nor prior model output can request a write.
	if !v.Blocked && policy.OrganizationRole(r.Request.Role) == policy.OrganizationRoleStudent {
		prompt = "Create an age-appropriate educational image for a student aged 13–17. Avoid sexual, graphic or dangerous imagery.\n" + prompt
		v, err = s.check(ctx, prompt, a.PrivateValues)
		if err != nil {
			return err
		}
	}
	*opened = true
	if err = emit("run.started", startPayload(r)); err != nil {
		return errClientWrite
	}
	if v.Blocked {
		block(o, a.Locale, v.Category)
		return nil
	}
	id := uuid.New()
	ratio := r.ImageGeneration.AspectRatio
	if err = imageStarted(emit, id, ratio); err != nil {
		return errClientWrite
	}
	data, err := s.imageProvider.GenerateImage(ctx, ImageGenerateRequest{TenantID: a.Tenant.String(), UserID: a.User.String(), AspectRatio: ratio, Prompt: prompt})
	if err != nil {
		return err
	}
	// Once the provider returns an image, moderation or storage failures do
	// not undo its cost. All earlier failures release the reservation.
	o.Cost = s.cfg.ImageMicros
	o.ImagesOut = 1
	pixels, width, height, err := labelGeneratedPNG(data.PNG)
	if err != nil {
		return err
	}
	checkCtx, cancel := context.WithTimeout(ctx, time.Minute)
	v, err = s.moderation.Check(checkCtx, "", a.PrivateValues, ChatImage{MediaType: "image/png", Data: pixels})
	cancel()
	if err != nil {
		return err
	}
	if v.Blocked {
		block(o, a.Locale, v.Category)
		return nil
	}
	sum := sha256.Sum256(pixels)
	meta := ImageMetadata{ImageID: id, AspectRatio: ratio, MediaType: "image/png", Width: width, Height: height, Size: len(pixels), SHA256: hex.EncodeToString(sum[:]), AIGenerated: true}
	content := o.Text + imageReference(id)
	if err = s.storeGeneratedImage(ctx, a, r, GeneratedImage{ImageMetadata: meta, MessageOffset: len(o.Text)}, pixels, content); err != nil {
		return err
	}
	o.Text = content
	o.Status, o.Reason, o.Code = "complete", "stop", ""
	if err = emit("image.completed", meta); err != nil {
		return errClientWrite
	}
	if err = emit("text.delta", map[string]any{"seq": 1, "text": content}); err != nil {
		return errClientWrite
	}
	return nil
}

type imageVersionWriter interface {
	PutVersioned(context.Context, string, io.Reader, int64, string) (objectstorage.PutResult, error)
}

func (s *Service) storeGeneratedImage(ctx context.Context, a Actor, r pendingRun, img GeneratedImage, data []byte, content string) error {
	backend, status := "inline_dev", "ready"
	var key, version *string
	if !s.inline {
		backend, status = "b2", "pending"
		path := "lavie-images/" + a.Tenant.String() + "/" + img.ImageID.String() + ".png"
		key = &path
	}
	// A pending B2 intent contains only approved metadata. A failed upload
	// can leave an orphan covered by the prefix lifecycle. Never retry PUT
	// after losing the response to this unique key.
	insert := func(ctx context.Context, tx pgx.Tx) error {
		var inline []byte
		if s.inline {
			inline = data
		}
		_, err := tx.Exec(ctx, `INSERT INTO tutorhub.lavie_generated_images(id,tenant_id,owner_user_id,thread_id,message_id,aspect_ratio,width_px,height_px,size_bytes,sha256,provider,provider_model,storage_backend,object_key,inline_bytes,status,message_offset)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`, img.ImageID, a.Tenant, a.User, r.ThreadID, r.Assistant.ID, img.AspectRatio, img.Width, img.Height, img.Size, img.SHA256, s.cfg.Provider, s.cfg.ModelImage, backend, key, inline, status, img.MessageOffset)
		return err
	}
	if key != nil {
		writer, ok := s.objects.(imageVersionWriter)
		if !ok {
			return ErrStorageUnavailable
		}
		if err := s.transaction(ctx, insert); err != nil {
			return err
		}
		proof, err := writer.PutVersioned(ctx, *key, bytes.NewReader(data), int64(len(data)), "image/png")
		if err != nil || proof.VersionID == "" {
			recovered, e := s.recoverImageVersion(ctx, *key, img)
			if e != nil {
				return e
			}
			version = &recovered
		} else {
			version = &proof.VersionID
		}
	}
	return s.transaction(ctx, func(ctx context.Context, tx pgx.Tx) error {
		if key == nil {
			if err := insert(ctx, tx); err != nil {
				return err
			}
		} else {
			tag, err := tx.Exec(ctx, `UPDATE tutorhub.lavie_generated_images SET status='ready',storage_version_id=$4,updated_at=now() WHERE `+owner+` AND id=$3 AND status='pending'`, a.Tenant, a.User, img.ImageID, version)
			if err != nil {
				return err
			}
			if tag.RowsAffected() != 1 {
				return ErrConflict
			}
		}
		tag, err := tx.Exec(ctx, `UPDATE tutorhub.lavie_messages SET content=$4,updated_at=now() WHERE `+owner+` AND id=$3 AND status='streaming'`, a.Tenant, a.User, r.Assistant.ID, content)
		if err == nil && tag.RowsAffected() != 1 {
			return ErrConflict
		}
		return err
	})
}

func (s *Service) recoverImageVersion(ctx context.Context, key string, img GeneratedImage) (string, error) {
	head, err := s.objects.Head(ctx, key)
	if err != nil || head.VersionID == "" || head.ContentLength != int64(img.Size) {
		return "", ErrStorageUnavailable
	}
	obj, err := s.objects.GetVersion(ctx, key, head.VersionID)
	if err != nil {
		return "", ErrStorageUnavailable
	}
	if obj.Body == nil {
		return "", ErrStorageUnavailable
	}
	defer obj.Body.Close()
	if obj.VersionID != head.VersionID || obj.ContentLength != int64(img.Size) {
		return "", ErrStorageUnavailable
	}
	digest := sha256.New()
	n, err := io.Copy(digest, io.LimitReader(obj.Body, int64(img.Size)+1))
	if err != nil || n != int64(img.Size) || hex.EncodeToString(digest.Sum(nil)) != img.SHA256 {
		return "", ErrStorageUnavailable
	}
	return head.VersionID, nil
}

const readableImage = ` FROM tutorhub.lavie_generated_images g
 JOIN tutorhub.lavie_messages m ON (m.tenant_id,m.owner_user_id,m.thread_id,m.id)=(g.tenant_id,g.owner_user_id,g.thread_id,g.message_id)
 JOIN tutorhub.lavie_threads t ON (t.tenant_id,t.owner_user_id,t.id)=(m.tenant_id,m.owner_user_id,m.thread_id)
 WHERE g.tenant_id=$1 AND g.owner_user_id=$2 AND g.id=$3 AND g.status='ready' AND g.retention_until>clock_timestamp()
 AND m.status IN ('complete','interrupted','streaming') AND t.hidden_at IS NULL`

func (s *Service) imageRow(ctx context.Context, a Actor, id uuid.UUID, withBytes bool) (backend, key, version string, data []byte, expiry time.Time, err error) {
	err = s.scoped(ctx, a, target{image: &id}, func(ctx context.Context, tx pgx.Tx, _ string) error {
		e := tx.QueryRow(ctx, `SELECT g.storage_backend,coalesce(g.object_key,''),coalesce(g.storage_version_id,''),CASE WHEN $4 THEN g.inline_bytes END,g.retention_until`+readableImage, a.Tenant, a.User, id, withBytes).Scan(&backend, &key, &version, &data, &expiry)
		if errors.Is(e, pgx.ErrNoRows) {
			return ErrMissing
		}
		return e
	})
	return
}
