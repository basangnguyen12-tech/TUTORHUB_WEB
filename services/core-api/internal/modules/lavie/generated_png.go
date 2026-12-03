package lavie

import (
	"bytes"
	"encoding/binary"
	"hash/crc32"
	"image/png"
)

const provenanceText = "Software\x00Lavie AI (AI-generated)"

// Validate the entire pixel stream. Keep the original pixel encoding and
// discard upstream text/EXIF metadata before hashing and moderating the result.
func labelGeneratedPNG(input []byte) ([]byte, int, int, error) {
	if len(input) > maxGeneratedPNG || len(input) < 33 || !bytes.Equal(input[:8], []byte("\x89PNG\r\n\x1a\n")) {
		return nil, 0, 0, ErrProviderUnavailable
	}
	cfg, err := png.DecodeConfig(bytes.NewReader(input))
	if err != nil || cfg.Width < 64 || cfg.Height < 64 || cfg.Width > 4096 || cfg.Height > 4096 {
		return nil, 0, 0, ErrProviderUnavailable
	}
	out := bytes.NewBuffer(make([]byte, 0, len(input)+len(provenanceText)+12))
	out.Write(input[:8])
	for remaining := input[8:]; len(remaining) >= 12; {
		n := int64(binary.BigEndian.Uint32(remaining[:4]))
		if n > int64(len(remaining)-12) {
			break
		}
		chunk := remaining[:12+n]
		remaining = remaining[len(chunk):]
		if crc32.ChecksumIEEE(chunk[4:8+n]) != binary.BigEndian.Uint32(chunk[8+n:]) {
			break
		}
		switch string(chunk[4:8]) {
		case "acTL", "fcTL", "fdAT":
			// A still-image moderation request cannot validate additional frames.
			return nil, 0, 0, ErrProviderUnavailable
		case "eXIf", "tEXt", "iTXt", "zTXt":
			continue
		case "IEND":
			if n != 0 || len(remaining) != 0 {
				return nil, 0, 0, ErrProviderUnavailable
			}
			var label [12 + len(provenanceText)]byte
			binary.BigEndian.PutUint32(label[:4], uint32(len(provenanceText)))
			copy(label[4:], "tEXt"+provenanceText)
			binary.BigEndian.PutUint32(label[len(label)-4:], crc32.ChecksumIEEE(label[4:len(label)-4]))
			out.Write(label[:])
			out.Write(chunk)
			if out.Len() > maxGeneratedPNG {
				return nil, 0, 0, ErrProviderUnavailable
			}
			if _, err = png.Decode(bytes.NewReader(out.Bytes())); err != nil {
				return nil, 0, 0, ErrProviderUnavailable
			}
			return out.Bytes(), cfg.Width, cfg.Height, nil
		}
		out.Write(chunk)
	}
	return nil, 0, 0, ErrProviderUnavailable
}
