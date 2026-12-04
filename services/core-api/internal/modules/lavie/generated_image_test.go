package lavie

import (
	"bytes"
	"encoding/binary"
	"encoding/json"
	"hash/crc32"
	"net/http"
	"strings"
	"testing"

	"github.com/google/uuid"
)

func TestImageProviderOfficialContract(t *testing.T) {
	cfg := providerTestConfig()
	cfg.ModelImage = "gpt-image-2"
	p := &openAIProvider{cfg: cfg, official: true, base: cfg.BaseURL}
	calls := 0
	for _, tt := range []struct{ ratio, size string }{{"1:1", "1024x1024"}, {"16:9", "1536x1024"}, {"9:16", "1024x1536"}} {
		input := ImageGenerateRequest{TenantID: "tenant", UserID: "learner", Prompt: "A flower", AspectRatio: tt.ratio}
		fixture, err := (fakeProvider{}).GenerateImage(t.Context(), input)
		if err != nil {
			t.Fatal(err)
		}
		p.client = &http.Client{Transport: fixtureTransport{handler: func(w http.ResponseWriter, r *http.Request) {
			calls++
			var m map[string]any
			if err := json.NewDecoder(r.Body).Decode(&m); err != nil {
				t.Fatal(err)
			}
			if r.URL.String() != cfg.BaseURL+"/images/generations" || r.Method != "POST" || r.Header.Get("Authorization") != "Bearer "+cfg.APIKey || m["store"] != nil || len(m) != 8 || m["model"] != cfg.ModelImage || m["prompt"] != input.Prompt || m["size"] != tt.size || m["quality"] != "medium" || m["output_format"] != "png" || m["moderation"] != "auto" || m["n"] != 1.0 || m["safety_identifier"] != safetyID(cfg.SafetyIDKey, input.TenantID, input.UserID) {
				t.Fatal("wrong image request contract")
			}
			w.Header().Set("Content-Type", "application/json")
			json.NewEncoder(w).Encode(map[string]any{"data": []map[string]any{{"b64_json": fixture.PNG}}})
		}}}
		out, err := p.GenerateImage(t.Context(), input)
		if err != nil || !bytes.Equal(out.PNG, fixture.PNG) {
			t.Fatal("image response", err)
		}
	}
	for _, base := range []string{cfg.BaseURL, "https://example.invalid"} {
		p.base = base
		p.cfg.CustomOwnerTest = base == cfg.BaseURL
		if _, err := p.GenerateImage(t.Context(), ImageGenerateRequest{}); err == nil {
			t.Fatal("custom image backend accepted")
		}
	}
	if calls != 3 {
		t.Fatal("unexpected network request")
	}
	p.official = false
	p.base = "https://owner.example/v1"
	p.cfg.CustomOwnerTest = true
	p.cfg.CustomMediaFakeDemo = true
	demoOut, err := p.GenerateImage(t.Context(), ImageGenerateRequest{TenantID: "tenant", UserID: "learner", Prompt: "Demo diagram", AspectRatio: "16:9"})
	if err != nil || len(demoOut.PNG) == 0 || calls != 3 {
		t.Fatal("custom media demo fake should stay local without network request", err)
	}
}

func TestGeneratedPNGMetadataAndIntegrity(t *testing.T) {
	img, err := (fakeProvider{}).GenerateImage(t.Context(), ImageGenerateRequest{AspectRatio: "16:9"})
	if err != nil {
		t.Fatal(err)
	}
	chunk := func(kind, payload string) []byte {
		b := make([]byte, 12+len(payload))
		binary.BigEndian.PutUint32(b[:4], uint32(len(payload)))
		copy(b[4:], kind+payload)
		binary.BigEndian.PutUint32(b[len(b)-4:], crc32.ChecksumIEEE(b[4:len(b)-4]))
		return b
	}
	sensitive := chunk("eXIf", "private camera metadata")
	withMetadata := append(bytes.Clone(img.PNG[:33]), sensitive...)
	withMetadata = append(withMetadata, chunk("iTXt", "XML:com.adobe.xmp\x00private metadata")...)
	withMetadata = append(withMetadata, img.PNG[33:]...)
	data, w, h, err := labelGeneratedPNG(withMetadata)
	if err != nil || w != 160 || h != 90 || bytes.Contains(data, []byte("private")) || bytes.Count(data, []byte(provenanceText)) != 1 {
		t.Fatal("PNG metadata/dimensions", err)
	}
	corrupt := bytes.Clone(data)
	corrupt[len(corrupt)-1] ^= 1
	animated := append(bytes.Clone(img.PNG[:33]), chunk("acTL", string(make([]byte, 8)))...)
	animated = append(animated, img.PNG[33:]...)
	for _, bad := range [][]byte{corrupt, animated, append(bytes.Clone(data), 0), data[:len(data)-12], bytes.Repeat([]byte{0}, maxGeneratedPNG+1)} {
		if _, _, _, err := labelGeneratedPNG(bad); err == nil {
			t.Fatal("invalid image accepted")
		}
	}
}

func TestReplayOnlyResolvesTheStoredImageOffset(t *testing.T) {
	id := uuid.New()
	ref := imageReference(id)
	prefix := "Ví dụ 🖼️" + ref + "Ảnh thực"
	m := Message{Content: prefix + ref, GeneratedImages: []GeneratedImage{{ImageMetadata: ImageMetadata{ImageID: id}, MessageOffset: len(prefix)}}}
	var content strings.Builder
	calls := 0
	err := replayOutput(m, nil, func(event string, data any) error {
		switch event {
		case "text.delta":
			content.WriteString(data.(map[string]any)["text"].(string))
		case "image.completed":
			if content.String() != prefix {
				t.Fatal("matched a user-supplied token")
			}
			calls++
		}
		return nil
	})
	if err != nil || calls != 1 || content.String() != m.Content {
		t.Fatal("image replay mismatch", err)
	}
}
