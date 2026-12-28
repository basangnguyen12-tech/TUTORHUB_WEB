package identity

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"errors"
	"fmt"
	"image/jpeg"
	"image/png"
	"io"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/tutorhub-v2/core-api/internal/platform/objectstorage"
)

const (
	// MaximumAvatarBytes caps one profile avatar upload at 2 MiB (ADR-0058).
	MaximumAvatarBytes     = 2 * 1024 * 1024
	maximumAvatarDimension = 4096
	avatarObjectTimeout    = 20 * time.Second
	maxMemoryAvatarEntries = 64
)

var (
	ErrAvatarNotFound           = errors.New("avatar not found")
	ErrAvatarTooLarge           = errors.New("avatar exceeds maximum size")
	ErrAvatarUnsupported        = errors.New("avatar media type is not supported")
	ErrAvatarStorageUnavailable = errors.New("avatar storage is unavailable")
)

// AvatarObjectStore matches *objectstorage.B2Store without coupling callers
// outside identity to AWS SDK types.
type AvatarObjectStore interface {
	Put(ctx context.Context, key string, body io.Reader, contentLength int64, contentType string) error
	Get(ctx context.Context, key string) (objectstorage.Object, error)
	Delete(ctx context.Context, key string) error
}

type AvatarContent struct {
	Body          io.ReadCloser
	ContentLength int64
	ContentType   string
}

type AvatarAPI interface {
	UploadAvatar(ctx context.Context, principal Principal, content []byte) (User, error)
	DeleteAvatar(ctx context.Context, principal Principal) (User, error)
	ReadUserAvatar(ctx context.Context, principal Principal, targetUserID uuid.UUID) (AvatarContent, error)
}

type AvatarLookupRepository interface {
	LookupAuthorizedAvatarKey(
		ctx context.Context,
		viewerID uuid.UUID,
		activeTenantID *uuid.UUID,
		targetUserID uuid.UUID,
	) (string, error)
}

// AvatarURL builds a deterministic, versioned same-origin avatar URL from a
// user's stored avatar_object_key without exposing internal bucket keys.
func AvatarURL(userID uuid.UUID, avatarObjectKey string) string {
	trimmed := strings.TrimSpace(avatarObjectKey)
	if userID == uuid.Nil || trimmed == "" {
		return ""
	}
	digest := sha256.Sum256([]byte(trimmed))
	return "/api/v1/users/" + userID.String() + "/avatar?v=" + hex.EncodeToString(digest[:4])
}

func withAvatarURL(user User) User {
	user.AvatarURL = AvatarURL(user.ID, user.AvatarObjectKey)
	return user
}

func (service *Service) ConfigureAvatarStorage(store AvatarObjectStore, allowMemoryFallback bool) {
	if service == nil {
		return
	}
	if store != nil {
		service.avatarStore = store
		return
	}
	if allowMemoryFallback {
		service.avatarStore = newMemoryAvatarStore()
	}
}

func (service *Service) UploadAvatar(
	ctx context.Context,
	principal Principal,
	content []byte,
) (User, error) {
	if err := validatePrincipal(principal); err != nil {
		return User{}, err
	}
	if service.avatarStore == nil {
		return User{}, ErrAvatarStorageUnavailable
	}
	if len(content) == 0 {
		return User{}, fmt.Errorf("%w: avatar file is empty", ErrInvalidProfile)
	}
	if len(content) > MaximumAvatarBytes {
		return User{}, ErrAvatarTooLarge
	}
	mediaType, extension, err := classifyAvatarImage(content)
	if err != nil {
		return User{}, err
	}

	current, err := service.repository.GetProfile(ctx, principal.User.ID)
	if err != nil {
		return User{}, err
	}
	previousKey := strings.TrimSpace(current.AvatarObjectKey)
	objectKey := "avatars/" + principal.User.ID.String() + "/" + uuid.NewString() + extension

	putCtx, cancel := context.WithTimeout(ctx, avatarObjectTimeout)
	err = service.avatarStore.Put(
		putCtx,
		objectKey,
		bytes.NewReader(content),
		int64(len(content)),
		mediaType,
	)
	cancel()
	if err != nil {
		return User{}, fmt.Errorf("store profile avatar: %w", err)
	}

	updated, err := service.UpdateProfile(ctx, principal, ProfilePatch{
		AvatarObjectKey: &objectKey,
	})
	if err != nil {
		delCtx, delCancel := context.WithTimeout(context.Background(), avatarObjectTimeout)
		_ = service.avatarStore.Delete(delCtx, objectKey)
		delCancel()
		return User{}, err
	}
	if previousKey != "" && previousKey != objectKey {
		delCtx, delCancel := context.WithTimeout(context.Background(), avatarObjectTimeout)
		_ = service.avatarStore.Delete(delCtx, previousKey)
		delCancel()
	}
	return withAvatarURL(updated), nil
}

func (service *Service) DeleteAvatar(
	ctx context.Context,
	principal Principal,
) (User, error) {
	if err := validatePrincipal(principal); err != nil {
		return User{}, err
	}
	current, err := service.repository.GetProfile(ctx, principal.User.ID)
	if err != nil {
		return User{}, err
	}
	previousKey := strings.TrimSpace(current.AvatarObjectKey)
	empty := ""
	updated, err := service.UpdateProfile(ctx, principal, ProfilePatch{
		AvatarObjectKey: &empty,
	})
	if err != nil {
		return User{}, err
	}
	if previousKey != "" && service.avatarStore != nil {
		delCtx, delCancel := context.WithTimeout(context.Background(), avatarObjectTimeout)
		_ = service.avatarStore.Delete(delCtx, previousKey)
		delCancel()
	}
	return withAvatarURL(updated), nil
}

func (service *Service) ReadUserAvatar(
	ctx context.Context,
	principal Principal,
	targetUserID uuid.UUID,
) (AvatarContent, error) {
	if err := validatePrincipal(principal); err != nil {
		return AvatarContent{}, err
	}
	if targetUserID == uuid.Nil {
		return AvatarContent{}, ErrAvatarNotFound
	}
	if service.avatarStore == nil {
		return AvatarContent{}, ErrAvatarNotFound
	}

	objectKey, err := service.lookupAuthorizedAvatarKey(ctx, principal, targetUserID)
	if err != nil {
		return AvatarContent{}, err
	}
	objectKey = strings.TrimSpace(objectKey)
	if objectKey == "" {
		return AvatarContent{}, ErrAvatarNotFound
	}
	mediaType := avatarContentTypeFromKey(objectKey)
	if mediaType == "" {
		return AvatarContent{}, ErrAvatarNotFound
	}

	getCtx, cancel := context.WithTimeout(ctx, avatarObjectTimeout)
	object, err := service.avatarStore.Get(getCtx, objectKey)
	if err != nil {
		cancel()
		return AvatarContent{}, ErrAvatarNotFound
	}
	if object.Body == nil || object.ContentLength <= 0 || object.ContentLength > MaximumAvatarBytes {
		if object.Body != nil {
			_ = object.Body.Close()
		}
		cancel()
		return AvatarContent{}, ErrAvatarNotFound
	}
	return AvatarContent{
		Body:          &cancelOnCloseReader{ReadCloser: object.Body, cancel: cancel},
		ContentLength: object.ContentLength,
		ContentType:   mediaType,
	}, nil
}

func (service *Service) lookupAuthorizedAvatarKey(
	ctx context.Context,
	principal Principal,
	targetUserID uuid.UUID,
) (string, error) {
	if lookup, ok := service.repository.(AvatarLookupRepository); ok {
		var activeTenantID *uuid.UUID
		if principal.ActiveTenant != nil && principal.ActiveTenant.ID != uuid.Nil {
			id := principal.ActiveTenant.ID
			activeTenantID = &id
		}
		return lookup.LookupAuthorizedAvatarKey(ctx, principal.User.ID, activeTenantID, targetUserID)
	}
	if targetUserID == principal.User.ID {
		profile, err := service.repository.GetProfile(ctx, principal.User.ID)
		if err != nil {
			return "", err
		}
		if strings.TrimSpace(profile.AvatarObjectKey) == "" {
			return "", ErrAvatarNotFound
		}
		return profile.AvatarObjectKey, nil
	}
	return "", ErrAvatarNotFound
}

func (repository *PostgresRepository) LookupAuthorizedAvatarKey(
	ctx context.Context,
	viewerID uuid.UUID,
	activeTenantID *uuid.UUID,
	targetUserID uuid.UUID,
) (string, error) {
	queryContext, cancel := context.WithTimeout(ctx, repository.queryTimeout)
	defer cancel()

	transaction, err := repository.database.Begin(queryContext)
	if err != nil {
		return "", fmt.Errorf("begin avatar lookup: %w", err)
	}
	defer func() { _ = transaction.Rollback(context.Background()) }()

	var objectKey string
	if viewerID == targetUserID {
		err := transaction.QueryRow(
			queryContext,
			`SELECT COALESCE(avatar_object_key, '')
FROM tutorhub.users
WHERE id = $1 AND status = 'active'`,
			viewerID,
		).Scan(&objectKey)
		if errors.Is(err, pgx.ErrNoRows) {
			return "", ErrAvatarNotFound
		}
		if err != nil {
			return "", fmt.Errorf("lookup own avatar key: %w", err)
		}
		if strings.TrimSpace(objectKey) == "" {
			return "", ErrAvatarNotFound
		}
		return objectKey, nil
	}

	if activeTenantID == nil || *activeTenantID == uuid.Nil {
		return "", ErrAvatarNotFound
	}
	err = transaction.QueryRow(
		queryContext,
		`SELECT COALESCE(target_user.avatar_object_key, '')
FROM tutorhub.memberships AS viewer_member
JOIN tutorhub.memberships AS target_member
  ON target_member.tenant_id = viewer_member.tenant_id
JOIN tutorhub.users AS target_user
  ON target_user.id = target_member.user_id
WHERE viewer_member.tenant_id = $1
  AND viewer_member.user_id = $2
  AND viewer_member.status = 'active'
  AND target_member.user_id = $3
  AND target_member.status = 'active'
  AND target_user.status = 'active'`,
		*activeTenantID,
		viewerID,
		targetUserID,
	).Scan(&objectKey)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", ErrAvatarNotFound
	}
	if err != nil {
		return "", fmt.Errorf("lookup workspace member avatar key: %w", err)
	}
	if strings.TrimSpace(objectKey) == "" {
		return "", ErrAvatarNotFound
	}
	return objectKey, nil
}

func avatarContentTypeFromKey(key string) string {
	lower := strings.ToLower(strings.TrimSpace(key))
	switch {
	case strings.HasSuffix(lower, ".png"):
		return "image/png"
	case strings.HasSuffix(lower, ".jpg"), strings.HasSuffix(lower, ".jpeg"):
		return "image/jpeg"
	case strings.HasSuffix(lower, ".webp"):
		return "image/webp"
	default:
		return ""
	}
}

func classifyAvatarImage(content []byte) (mediaType string, extension string, err error) {
	switch {
	case len(content) >= 8 && bytes.Equal(content[:8], []byte{0x89, 'P', 'N', 'G', '\r', '\n', 0x1a, '\n'}):
		cfg, decodeErr := png.DecodeConfig(bytes.NewReader(content))
		if decodeErr != nil || !validAvatarBounds(cfg.Width, cfg.Height) {
			return "", "", ErrAvatarUnsupported
		}
		return "image/png", ".png", nil
	case len(content) >= 3 && content[0] == 0xff && content[1] == 0xd8 && content[2] == 0xff:
		cfg, decodeErr := jpeg.DecodeConfig(bytes.NewReader(content))
		if decodeErr != nil || !validAvatarBounds(cfg.Width, cfg.Height) {
			return "", "", ErrAvatarUnsupported
		}
		return "image/jpeg", ".jpg", nil
	case len(content) >= 30 && bytes.Equal(content[:4], []byte("RIFF")) && bytes.Equal(content[8:12], []byte("WEBP")):
		w, h, ok := decodeWebPBounds(content)
		if !ok || !validAvatarBounds(w, h) {
			return "", "", ErrAvatarUnsupported
		}
		return "image/webp", ".webp", nil
	default:
		return "", "", ErrAvatarUnsupported
	}
}

func validAvatarBounds(width, height int) bool {
	return width >= 1 && width <= maximumAvatarDimension &&
		height >= 1 && height <= maximumAvatarDimension
}

func decodeWebPBounds(content []byte) (int, int, bool) {
	if len(content) < 30 {
		return 0, 0, false
	}
	chunk := string(content[12:16])
	switch chunk {
	case "VP8 ":
		if len(content) < 30 || content[23] != 0x9d || content[24] != 0x01 || content[25] != 0x2a {
			return 0, 0, false
		}
		w := int(binary.LittleEndian.Uint16(content[26:28]) & 0x3fff)
		h := int(binary.LittleEndian.Uint16(content[28:30]) & 0x3fff)
		return w, h, true
	case "VP8L":
		if len(content) < 25 || content[20] != 0x2f {
			return 0, 0, false
		}
		bits := binary.LittleEndian.Uint32(content[21:25])
		w := int(bits&0x3fff) + 1
		h := int((bits>>14)&0x3fff) + 1
		return w, h, true
	case "VP8X":
		if len(content) < 30 {
			return 0, 0, false
		}
		w := int(uint32(content[24])|uint32(content[25])<<8|uint32(content[26])<<16) + 1
		h := int(uint32(content[27])|uint32(content[28])<<8|uint32(content[29])<<16) + 1
		return w, h, true
	default:
		return 0, 0, false
	}
}

type cancelOnCloseReader struct {
	io.ReadCloser
	cancel context.CancelFunc
	once   sync.Once
}

func (reader *cancelOnCloseReader) Close() error {
	err := reader.ReadCloser.Close()
	reader.once.Do(reader.cancel)
	return err
}

type memoryAvatarEntry struct {
	bytes       []byte
	contentType string
}

type memoryAvatarStore struct {
	mu      sync.RWMutex
	order   []string
	entries map[string]memoryAvatarEntry
}

func newMemoryAvatarStore() *memoryAvatarStore {
	return &memoryAvatarStore{
		entries: make(map[string]memoryAvatarEntry),
	}
}

func (store *memoryAvatarStore) Put(
	_ context.Context,
	key string,
	body io.Reader,
	contentLength int64,
	contentType string,
) error {
	if contentLength <= 0 || contentLength > MaximumAvatarBytes {
		return ErrAvatarTooLarge
	}
	raw, err := io.ReadAll(io.LimitReader(body, MaximumAvatarBytes+1))
	if err != nil {
		return err
	}
	if int64(len(raw)) > MaximumAvatarBytes {
		return ErrAvatarTooLarge
	}
	store.mu.Lock()
	defer store.mu.Unlock()
	if _, exists := store.entries[key]; !exists {
		if len(store.order) >= maxMemoryAvatarEntries {
			evict := store.order[0]
			store.order = store.order[1:]
			delete(store.entries, evict)
		}
		store.order = append(store.order, key)
	}
	store.entries[key] = memoryAvatarEntry{bytes: raw, contentType: contentType}
	return nil
}

func (store *memoryAvatarStore) Get(_ context.Context, key string) (objectstorage.Object, error) {
	store.mu.RLock()
	entry, ok := store.entries[key]
	store.mu.RUnlock()
	if !ok {
		return objectstorage.Object{}, ErrAvatarNotFound
	}
	copied := append([]byte(nil), entry.bytes...)
	return objectstorage.Object{
		Body:          io.NopCloser(bytes.NewReader(copied)),
		ContentLength: int64(len(copied)),
		ContentType:   entry.contentType,
	}, nil
}

func (store *memoryAvatarStore) Delete(_ context.Context, key string) error {
	store.mu.Lock()
	delete(store.entries, key)
	store.mu.Unlock()
	return nil
}
