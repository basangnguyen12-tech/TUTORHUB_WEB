package lavie

import (
	"bytes"
	"context"
	"encoding/json"
	"image"
	"image/color"
	"image/png"
	"strings"

	"github.com/tutorhub-v2/core-api/internal/config"
)

const maxGeneratedPNG = 10 << 20

type ImageGenerationInput struct {
	AspectRatio string `json:"aspect_ratio"`
}

func (in ImageGenerationInput) valid() bool {
	return in.AspectRatio == "1:1" || in.AspectRatio == "16:9" || in.AspectRatio == "9:16"
}

type ImageGenerateRequest struct {
	privatePayload
	TenantID, UserID, Prompt, AspectRatio string
}

type GeneratedImageData struct {
	privatePayload
	PNG []byte
}

type ImageProvider interface {
	GenerateImage(context.Context, ImageGenerateRequest) (GeneratedImageData, error)
}

// Reuse the approved provider transport. Owner-test gateways remain available
// for text conversations but cannot receive image generation requests.
func (s *Service) WithImageProvider(provider ImageProvider) *Service {
	s.imageProvider = provider
	return s
}

func (p *openAIProvider) GenerateImage(ctx context.Context, req ImageGenerateRequest) (GeneratedImageData, error) {
	if !p.official && p.cfg.CustomOwnerTest && p.cfg.CustomMediaFakeDemo && p.base != config.LavieOfficialURL {
		return (fakeProvider{}).GenerateImage(ctx, req)
	}
	if !p.official || p.base != config.LavieOfficialURL || p.cfg.CustomOwnerTest || len(p.cfg.SafetyIDKey) < 32 ||
		req.TenantID == "" || req.UserID == "" || p.cfg.ModelImage == "" {
		return GeneratedImageData{}, ErrProviderUnavailable
	}
	sizes := map[string]string{"1:1": "1024x1024", "16:9": "1536x1024", "9:16": "1024x1536"}
	size, ok := sizes[req.AspectRatio]
	if !ok || strings.TrimSpace(req.Prompt) == "" {
		return GeneratedImageData{}, ErrInvalid
	}
	safety := safetyID(p.cfg.SafetyIDKey, req.TenantID, req.UserID)
	body, err := json.Marshal(map[string]any{"model": p.cfg.ModelImage, "prompt": req.Prompt, "n": 1, "size": size, "quality": "medium", "moderation": "auto", "output_format": "png", "safety_identifier": safety})
	if err != nil {
		return GeneratedImageData{}, ErrProviderUnavailable
	}
	var out GeneratedImageData
	err = p.postMediaJSON(ctx, "/images/generations", "application/json", bytes.NewReader(body), len(body), safety, 4*((maxGeneratedPNG+2)/3)+65536, func(raw []byte) error {
		var result struct {
			Data []struct {
				PNG []byte `json:"b64_json"`
			} `json:"data"`
		}
		if json.Unmarshal(raw, &result) != nil || len(result.Data) != 1 || len(result.Data[0].PNG) == 0 || len(result.Data[0].PNG) > maxGeneratedPNG {
			return ErrProviderUnavailable
		}
		out.PNG = result.Data[0].PNG
		return nil
	})
	return out, err
}

var fixtureUnsafePixel = color.RGBA{R: 223, G: 59, B: 161, A: 255}

func (fakeProvider) GenerateImage(ctx context.Context, req ImageGenerateRequest) (GeneratedImageData, error) {
	if err := ctx.Err(); err != nil {
		return GeneratedImageData{}, err
	}
	if strings.Contains(req.Prompt, "#image-error") {
		return GeneratedImageData{}, ErrProviderUnavailable
	}
	width, height := 96, 96
	switch req.AspectRatio {
	case "1:1":
	case "16:9":
		width, height = 160, 90
	case "9:16":
		width, height = 90, 160
	default:
		return GeneratedImageData{}, ErrInvalid
	}
	img := image.NewRGBA(image.Rect(0, 0, width, height))
	for y := 0; y < height; y++ {
		for x := 0; x < width; x++ {
			img.SetRGBA(x, y, color.RGBA{R: uint8(25 + x), G: uint8(42 + y), B: 165, A: 255})
		}
	}
	if strings.Contains(req.Prompt, "#image-unsafe") {
		img.SetRGBA(0, 0, fixtureUnsafePixel)
	}
	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		return GeneratedImageData{}, err
	}
	return GeneratedImageData{PNG: buf.Bytes()}, nil
}

// Only the deterministic fake moderation adapter calls this fixture detector.
func isUnsafeFixturePNG(data []byte) bool {
	if len(data) > 32<<10 {
		return false
	}
	cfg, err := png.DecodeConfig(bytes.NewReader(data))
	if err != nil || cfg.Width > 160 || cfg.Height > 160 {
		return false
	}
	img, err := png.Decode(bytes.NewReader(data))
	return err == nil && color.RGBAModel.Convert(img.At(0, 0)) == fixtureUnsafePixel
}
