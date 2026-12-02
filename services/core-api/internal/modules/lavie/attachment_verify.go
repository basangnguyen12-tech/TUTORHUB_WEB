package lavie

import (
	"bytes"
	"compress/zlib"
	"encoding/binary"
	"encoding/hex"
	"hash/crc32"
	"image/jpeg"
	"image/png"
	"io"
	"regexp"
	"strings"

	"github.com/tutorhub-v2/core-api/internal/modules/content"
)

func verifyImage(data []byte, media string) (int, int, error) {
	var w, h int
	var err error
	switch media {
	case "image/png":
		if !bytes.HasPrefix(data, []byte("\x89PNG\r\n\x1a\n")) {
			return 0, 0, attachmentFailure("unsupported_media_type")
		}
		if err = checkPNGChunks(data[8:]); err == nil {
			cfg, e := png.DecodeConfig(bytes.NewReader(data))
			w, h, err = cfg.Width, cfg.Height, e
		}
	case "image/jpeg":
		if !bytes.HasPrefix(data, []byte{0xff, 0xd8, 0xff}) {
			return 0, 0, attachmentFailure("unsupported_media_type")
		}
		if err = checkJPEGSegments(data[2:]); err == nil {
			cfg, e := jpeg.DecodeConfig(bytes.NewReader(data))
			w, h, err = cfg.Width, cfg.Height, e
		}
	case "image/webp":
		w, h, err = checkWebP(data)
	default:
		return 0, 0, attachmentFailure("unsupported_media_type")
	}
	if err != nil {
		if e, ok := err.(*AttachmentError); ok {
			return 0, 0, e
		}
		return 0, 0, attachmentFailure("unsupported_media_type")
	}
	if w < 1 || h < 1 || w > 4096 || h > 4096 {
		return 0, 0, attachmentFailure("image_dimensions_exceeded")
	}
	return w, h, nil
}

func checkPNGChunks(b []byte) error {
	hasPixels := false
	for len(b) >= 12 {
		n := int64(binary.BigEndian.Uint32(b[:4]))
		if n > int64(len(b)-12) {
			break
		}
		tag := string(b[4:8])
		value := b[8 : 8+n]
		if tag == "eXIf" || ((tag == "iTXt" || tag == "tEXt" || tag == "zTXt") && (bytes.HasPrefix(value, []byte("XML:com.adobe.xmp\x00")) || bytes.HasPrefix(value, []byte("Raw profile type exif\x00")))) {
			return attachmentFailure("exif_metadata_present")
		}
		if crc32.ChecksumIEEE(b[4:8+n]) != binary.BigEndian.Uint32(b[8+n:12+n]) {
			break
		}
		b = b[12+n:]
		if tag == "IDAT" {
			hasPixels = true
		}
		if tag == "IEND" {
			if len(b) == 0 && n == 0 && hasPixels {
				return nil
			}
			break
		}
	}
	return attachmentFailure("unsupported_media_type")
}

// Continue through entropy-coded scans (FF00 stuffing and restart markers)
// so metadata between progressive JPEG scans cannot escape inspection.
func checkJPEGSegments(b []byte) error {
	inScan, hasScan := false, false
	for len(b) >= 2 {
		if inScan {
			p := bytes.IndexByte(b, 0xff)
			if p < 0 {
				break
			}
			b = b[p:]
		}
		if len(b) < 2 || b[0] != 0xff {
			break
		}
		for len(b) > 1 && b[1] == 0xff {
			b = b[1:]
		}
		if len(b) < 2 {
			break
		}
		marker := b[1]
		b = b[2:]
		if inScan && (marker == 0 || marker >= 0xd0 && marker <= 0xd7) {
			continue
		}
		inScan = false
		if marker == 0xd9 {
			if hasScan && len(b) == 0 {
				return nil
			}
			break
		}
		if marker == 0x01 {
			continue
		}
		if marker == 0 || marker == 0xd8 || len(b) < 2 {
			break
		}
		n := int(binary.BigEndian.Uint16(b[:2]))
		if n < 2 || n > len(b) {
			break
		}
		segment := b[2:n]
		if marker == 0xe1 && (bytes.HasPrefix(segment, []byte("Exif\x00\x00")) || bytes.HasPrefix(segment, []byte("http://ns.adobe.com/xap/")) || bytes.HasPrefix(segment, []byte("http://ns.adobe.com/xmp/"))) {
			return attachmentFailure("exif_metadata_present")
		}
		b = b[n:]
		if marker == 0xda {
			inScan, hasScan = true, true
		}
	}
	return attachmentFailure("unsupported_media_type")
}

func le24(b []byte) int { return int(b[0]) | int(b[1])<<8 | int(b[2])<<16 }

func checkWebP(b []byte) (int, int, error) {
	invalid := attachmentFailure("unsupported_media_type")
	if len(b) < 12 || string(b[:4]) != "RIFF" || string(b[8:12]) != "WEBP" || int64(binary.LittleEndian.Uint32(b[4:8])) != int64(len(b)-8) {
		return 0, 0, invalid
	}
	var width, height int
	hasImage := false
	b = b[12:]
	for len(b) >= 8 {
		n := int64(binary.LittleEndian.Uint32(b[4:8]))
		padded := n + n%2
		if padded > int64(len(b)-8) {
			return 0, 0, invalid
		}
		tag := string(b[:4])
		d := b[8 : 8+n]
		b = b[8+padded:]
		var w, h int
		switch tag {
		case "EXIF", "XMP ":
			return 0, 0, attachmentFailure("exif_metadata_present")
		case "VP8X":
			if len(d) != 10 || width != 0 {
				return 0, 0, invalid
			}
			if d[0]&0x0c != 0 {
				return 0, 0, attachmentFailure("exif_metadata_present")
			}
			w, h = le24(d[4:7])+1, le24(d[7:10])+1
		case "VP8 ":
			if len(d) < 10 || d[0]&1 != 0 || !bytes.Equal(d[3:6], []byte{0x9d, 0x01, 0x2a}) {
				return 0, 0, invalid
			}
			w, h = int(binary.LittleEndian.Uint16(d[6:8])&0x3fff), int(binary.LittleEndian.Uint16(d[8:10])&0x3fff)
			hasImage = true
		case "VP8L":
			if len(d) < 5 || d[0] != 0x2f {
				return 0, 0, invalid
			}
			bits := binary.LittleEndian.Uint32(d[1:5])
			w, h = int(bits&0x3fff)+1, int((bits>>14)&0x3fff)+1
			hasImage = true
		case "ANMF":
			if len(d) < 24 || width == 0 {
				return 0, 0, invalid
			}
			w, h = le24(d[6:9])+1, le24(d[9:12])+1
			if 2*le24(d[:3])+w > width || 2*le24(d[3:6])+h > height {
				return 0, 0, invalid
			}
			hasImage = true
		default:
			continue
		}
		if w < 1 || h < 1 || w > 4096 || h > 4096 {
			return 0, 0, attachmentFailure("image_dimensions_exceeded")
		}
		if width == 0 {
			width, height = w, h
		} else if tag != "ANMF" && (w != width || h != height) {
			return 0, 0, invalid
		}
	}
	if len(b) != 0 || !hasImage {
		return 0, 0, invalid
	}
	return width, height, nil
}

func verifyPDF(data []byte, r attachmentRow, declared *int) (int, error) {
	if !bytes.HasPrefix(data, []byte("%PDF-")) {
		return 0, attachmentFailure("unsupported_media_type")
	}
	if err := checkPDFNames(data); err != nil {
		return 0, err
	}
	digest, _ := hex.DecodeString(r.digest)
	result, err := content.VerifyViewerDocument(bytes.NewReader(data), content.MediaTypePDF, r.SizeBytes, digest)
	if err != nil {
		return 0, err
	}
	if result.ActiveContent || result.RejectionReason == content.RejectPDFEncrypted {
		return 0, attachmentFailure("pdf_active_content")
	}
	if result.RejectionReason == content.RejectPDFTooManyPages || result.PageCount > 50 {
		return 0, attachmentFailure("page_limit_exceeded")
	}
	if !result.Ready {
		return 0, attachmentFailure("unsupported_media_type")
	}
	if declared != nil && *declared != result.PageCount {
		return 0, attachmentFailure("page_count_mismatch")
	}
	return result.PageCount, nil
}

// These are the object-stream dictionary forms we can inspect completely.
// A filter chain, predictor or indirect filter may transform the names again
// after inflation, so it cannot safely use the simple Flate reader below.
var supportedObjectStreamDict = regexp.MustCompile(`^\s*<<\s*(?:(?:/Type\s*/ObjStm|/N\s*\d+|/First\s*\d+|/Length\s*\d+(?:\s+\d+\s+R)?|/Filter\s*(?:/FlateDecode|\[\s*/FlateDecode\s*\]))\s*)+>>\s*$`)

// The classroom verifier recognizes active dictionary names in ordinary and
// Flate object streams. Add RichMedia and enforce a fail-closed policy for
// object streams whose encoding cannot be inspected. Decode #xx name escapes.
func checkPDFNames(data []byte) error {
	budget := int64(64 << 20)
	pages := 0
	checkName := func(name string) error {
		if name == "Page" {
			pages++
			if pages > 50 {
				return attachmentFailure("page_limit_exceeded")
			}
		}
		return blockedPDFName(name)
	}
	return walkPDFNames(data, func(name string, tail []byte) error {
		if name != "ObjStm" {
			return checkName(name)
		}
		const dictLimit = 1 << 16
		header := tail[:min(len(tail), dictLimit)]
		pos := bytes.Index(header, []byte("stream"))
		if pos < 0 {
			return attachmentFailure("unsupported_media_type")
		}
		offset := len(data) - len(tail)
		before := data[max(0, offset-dictLimit):offset]
		start := bytes.LastIndex(before, []byte("obj"))
		if start < 0 {
			return attachmentFailure("unsupported_media_type")
		}
		dict := data[offset-len(before)+start+len("obj") : offset+pos]
		if !supportedObjectStreamDict.Match(dict) || bytes.Count(dict, []byte("/Filter")) > 1 {
			return attachmentFailure("unsupported_media_type")
		}
		if !bytes.Contains(dict, []byte("/Filter")) {
			return nil
		} // uncompressed names are in the outer scan
		raw := tail[pos+len("stream"):]
		switch {
		case bytes.HasPrefix(raw, []byte("\r\n")):
			raw = raw[2:]
		case len(raw) > 0 && (raw[0] == '\r' || raw[0] == '\n'):
			raw = raw[1:]
		default:
			return attachmentFailure("unsupported_media_type")
		}
		z, err := zlib.NewReader(bytes.NewReader(raw))
		if err != nil {
			// An opaque object stream could hide an action missed by the
			// classroom viewer. Accept this form only with verified decoding.
			return attachmentFailure("unsupported_media_type")
		}
		limit := min(int64(16<<20), budget)
		decoded, err := io.ReadAll(io.LimitReader(z, limit+1))
		z.Close()
		if err != nil || int64(len(decoded)) > limit {
			return attachmentFailure("unsupported_media_type")
		}
		budget -= int64(len(decoded))
		return walkPDFNames(decoded, func(n string, _ []byte) error { return checkName(n) })
	})
}

func blockedPDFName(name string) error {
	if strings.HasPrefix(name, "RichMedia") {
		return attachmentFailure("pdf_active_content")
	}
	switch name {
	case "JavaScript", "JS", "Launch", "EmbeddedFile", "EmbeddedFiles", "XFA", "Encrypt", "OpenAction", "AA":
		return attachmentFailure("pdf_active_content")
	}
	return nil
}

func walkPDFNames(b []byte, visit func(string, []byte) error) error {
	for {
		p := bytes.IndexByte(b, '/')
		if p < 0 {
			return nil
		}
		b = b[p+1:]
		var decoded [32]byte
		length := 0
		for len(b) > 0 && b[0] > 32 && bytes.IndexByte([]byte("()<>[]{}/%"), b[0]) < 0 {
			c := b[0]
			b = b[1:]
			if c == '#' && len(b) >= 2 {
				var escaped [1]byte
				if _, e := hex.Decode(escaped[:], b[:2]); e == nil {
					c = escaped[0]
					b = b[2:]
				}
			}
			if length < len(decoded) {
				decoded[length] = c
			}
			length++
		}
		if length > 0 && length <= len(decoded) {
			if err := visit(string(decoded[:length]), b); err != nil {
				return err
			}
		}
	}
}
