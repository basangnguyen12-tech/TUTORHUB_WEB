package lavie

import (
	"bytes"
	"compress/zlib"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"errors"
	"fmt"
	"hash/crc32"
	"image"
	"image/jpeg"
	"image/png"
	"strings"
	"testing"
	"unicode/utf8"

	"github.com/google/uuid"
)

func fixtureAttachment(kind, media string, data []byte) attachmentRow {
	sum := sha256.Sum256(data)
	return attachmentRow{Attachment: Attachment{Kind: kind, MediaType: media, SizeBytes: int64(len(data))}, digest: hex.EncodeToString(sum[:])}
}

func expectAttachmentCode(t *testing.T, err error, code string) {
	t.Helper()
	var failure *AttachmentError
	if !errors.As(err, &failure) || failure.Code != code {
		t.Fatalf("expected %s, got %v", code, err)
	}
}

func pngFixture(t *testing.T, width int) []byte {
	t.Helper()
	var out bytes.Buffer
	if err := png.Encode(&out, image.NewGray(image.Rect(0, 0, width, 2))); err != nil {
		t.Fatal(err)
	}
	return out.Bytes()
}

func pngWithMetadata(t *testing.T) []byte {
	t.Helper()
	b := pngFixture(t, 3)
	var metadata []byte
	metadata = binary.BigEndian.AppendUint32(metadata, 3)
	metadata = append(metadata, []byte("eXIfabc")...)
	metadata = binary.BigEndian.AppendUint32(metadata, crc32.ChecksumIEEE(metadata[4:]))
	return bytes.Join([][]byte{b[:len(b)-12], metadata, b[len(b)-12:]}, nil)
}

func TestAttachmentImageVerification(t *testing.T) {
	p := pngFixture(t, 3)
	w, h, err := verifyImage(p, "image/png")
	if err != nil || w != 3 || h != 2 {
		t.Fatalf("png %dx%d err=%v", w, h, err)
	}
	_, _, err = verifyImage(pngWithMetadata(t), "image/png")
	expectAttachmentCode(t, err, "exif_metadata_present")
	_, _, err = verifyImage(pngFixture(t, 4097), "image/png")
	expectAttachmentCode(t, err, "image_dimensions_exceeded")
	_, _, err = verifyImage(p, "image/jpeg")
	expectAttachmentCode(t, err, "unsupported_media_type")

	var j bytes.Buffer
	if e := jpeg.Encode(&j, image.NewGray(image.Rect(0, 0, 4, 5)), nil); e != nil {
		t.Fatal(e)
	}
	w, h, err = verifyImage(j.Bytes(), "image/jpeg")
	if err != nil || w != 4 || h != 5 {
		t.Fatal(w, h, err)
	}
	for _, prefix := range []string{"Exif\x00\x00", "http://ns.adobe.com/xap/1.0/\x00"} {
		app1 := binary.BigEndian.AppendUint16([]byte{0xff, 0xe1}, uint16(2+len(prefix)))
		app1 = append(app1, prefix...)
		data := bytes.Join([][]byte{j.Bytes()[:2], app1, j.Bytes()[2:]}, nil)
		_, _, err = verifyImage(data, "image/jpeg")
		expectAttachmentCode(t, err, "exif_metadata_present")
	}
	// RIFF VP8L carries width/height minus one in its first header word.
	webp := []byte("RIFF\x12\x00\x00\x00WEBPVP8L\x05\x00\x00\x00\x2f\x01\x80\x00\x00\x00")
	w, h, err = verifyImage(webp, "image/webp")
	if err != nil || w != 2 || h != 3 {
		t.Fatal(w, h, err)
	}
	webp = append(webp, []byte("EXIF\x02\x00\x00\x00ab")...)
	binary.LittleEndian.PutUint32(webp[4:8], uint32(len(webp)-8))
	_, _, err = verifyImage(webp, "image/webp")
	expectAttachmentCode(t, err, "exif_metadata_present")
}

func pdfFixture(count int, extra string) []byte {
	return []byte(fmt.Sprintf("%%PDF-1.7\n1 0 obj <</Type /Catalog /Pages 2 0 R>> endobj\n2 0 obj <</Type /Pages /Count %d /Kids [3 0 R]>> endobj\n3 0 obj <</Type /Page /Parent 2 0 R>> endobj\n%s\ntrailer <</Root 1 0 R>>\n%%%%EOF\n", count, extra))
}

func TestAttachmentDocumentVerification(t *testing.T) {
	check := func(data []byte) (verifiedAttachment, error) {
		return verifyAttachment(fixtureAttachment("pdf", "application/pdf", data), data, AttachmentFinalizeInput{})
	}
	ok, err := check(pdfFixture(2, ""))
	if err != nil || *ok.pages != 2 {
		t.Fatal(ok, err)
	}
	_, err = check(pdfFixture(51, ""))
	expectAttachmentCode(t, err, "page_limit_exceeded")
	for _, entry := range []string{"/JavaScript", "/J#53", "/Encrypt", "/Launch", "/XFA", "/EmbeddedFiles", "/RichMedia"} {
		_, err = check(pdfFixture(1, "8 0 obj << /S "+entry+" >> endobj"))
		expectAttachmentCode(t, err, "pdf_active_content")
	}
	var compressed bytes.Buffer
	writer := zlib.NewWriter(&compressed)
	writer.Write([]byte("8 0 << /Subtype /Rich#4dedia >>"))
	writer.Close()
	_, err = check(pdfFixture(1, fmt.Sprintf("7 0 obj << /Type /ObjStm /N 1 /First 4 /Length %d /Filter /FlateDecode >>\nstream\n%v\nendstream endobj", compressed.Len(), compressed.String())))
	expectAttachmentCode(t, err, "pdf_active_content")
	text := []byte(strings.Repeat("a", attachmentTextLimit-1) + "đ!")
	v, err := verifyAttachment(fixtureAttachment("code", "text/plain", text), text, AttachmentFinalizeInput{})
	if err != nil || v.text == nil || len(*v.text) != attachmentTextLimit-1 || !utf8.ValidString(*v.text) {
		t.Fatal("UTF-8 truncation", err)
	}
	bad := []byte{'a', 0, 'b'}
	_, err = verifyAttachment(fixtureAttachment("text", "text/plain", bad), bad, AttachmentFinalizeInput{})
	expectAttachmentCode(t, err, "unsupported_media_type")
	_, err = verifyAttachment(fixtureAttachment("document", "application/zip", bad), bad, AttachmentFinalizeInput{})
	expectAttachmentCode(t, err, "unsupported_media_type")
	_, err = verifyAttachment(fixtureAttachment("text", "text/plain", []byte("new")), []byte("old"), AttachmentFinalizeInput{})
	expectAttachmentCode(t, err, "checksum_mismatch")
}

func TestAttachmentIntentValidation(t *testing.T) {
	in := AttachmentIntentInput{ClientAttachmentID: uuid.New(), Kind: "image", DisplayName: "camera.png", DeclaredMediaType: "image/png", ExpectedSizeBytes: 10 << 20, ChecksumSHA256: strings.Repeat("a", 64)}
	if err := validateIntent(in); err != nil {
		t.Fatal(err)
	}
	in.ExpectedSizeBytes++
	expectAttachmentCode(t, validateIntent(in), "size_limit_exceeded")
	in.ExpectedSizeBytes = 1
	in.Kind = "pdf_page_image"
	expectAttachmentCode(t, validateIntent(in), "page_limit_exceeded")
	in.Kind = "image"
	in.DeclaredMediaType = "image/svg+xml"
	expectAttachmentCode(t, validateIntent(in), "unsupported_media_type")
}
