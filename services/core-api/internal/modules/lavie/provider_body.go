package lavie

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"io"
	"strings"
)

// Both concurrent provider calls share immutable verified image bytes. The
// HTTP transport pulls base64 on demand, without an intermediate data URL or
// a second JSON-sized buffer. Content-Length is still known before the call.
type providerBody struct {
	parts  []io.Reader
	length int64
	err    error
}

func (b *providerBody) append(s string) {
	b.parts = append(b.parts, strings.NewReader(s))
	b.length += int64(len(s))
}
func (b *providerBody) json(v any) {
	data, err := json.Marshal(v)
	if err != nil {
		b.err = err
		return
	}
	b.parts = append(b.parts, bytes.NewReader(data))
	b.length += int64(len(data))
}
func (b *providerBody) dataURL(img ChatImage) {
	if (img.MediaType != "image/png" && img.MediaType != "image/jpeg" && img.MediaType != "image/webp") || len(img.Data) == 0 || len(img.Data) > 10<<20 {
		b.err = ErrProviderUnavailable
		return
	}
	b.append(`"data:` + img.MediaType + `;base64,`)
	b.parts = append(b.parts, &imageBase64Reader{raw: img.Data})
	b.length += int64(base64.StdEncoding.EncodedLen(len(img.Data)))
	b.append(`"`)
}
func (b *providerBody) chat(turns []ChatTurn, continuation ...json.RawMessage) {
	b.append("[")
	for i, turn := range turns {
		if i > 0 {
			b.append(",")
		}
		b.append(`{"role":`)
		b.json(turn.Role)
		b.append(`,"content":`)
		if len(turn.Images) == 0 {
			b.json(turn.Content)
		} else {
			b.append("[")
			b.json(map[string]string{"type": "input_text", "text": turn.Content})
			for _, img := range turn.Images {
				b.append(`,{"type":"input_image","detail":"auto","image_url":`)
				b.dataURL(img)
				b.append("}")
			}
			b.append("]")
		}
		b.append("}")
	}
	for _, item := range continuation {
		b.append(",")
		b.json(item)
	}
	b.append("]")
}
func (b *providerBody) moderation(text string, imgs []ChatImage) {
	if len(imgs) == 0 {
		b.json(text)
		return
	}
	b.append("[")
	b.json(map[string]string{"type": "text", "text": text})
	for _, img := range imgs {
		b.append(`,{"type":"image_url","image_url":{"url":`)
		b.dataURL(img)
		b.append("}}")
	}
	b.append("]")
}

type imageBase64Reader struct {
	raw     []byte
	pending []byte
	buffer  [4 * 1024]byte
}

func (r *imageBase64Reader) Read(dst []byte) (int, error) {
	if len(r.pending) == 0 {
		if len(r.raw) == 0 {
			return 0, io.EOF
		}
		// Intermediate chunks end at a 3-byte boundary. Only the final chunk
		// can produce padding.
		n := min(3*1024, len(r.raw))
		r.pending = r.buffer[:base64.StdEncoding.EncodedLen(n)]
		base64.StdEncoding.Encode(r.pending, r.raw[:n])
		r.raw = r.raw[n:]
	}
	n := copy(dst, r.pending)
	r.pending = r.pending[n:]
	return n, nil
}
