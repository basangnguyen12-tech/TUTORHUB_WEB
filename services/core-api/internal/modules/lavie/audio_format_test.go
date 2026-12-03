package lavie

import (
	"bytes"
	"context"
	"encoding/binary"
	"errors"
	"testing"
)

func testVoiceWAV(t *testing.T) []byte {
	t.Helper()
	out, err := (fakeVoiceProvider{}).Synthesize(context.Background(), SpeechRequest{})
	if err != nil {
		t.Fatal(err)
	}
	return out.Data
}

func smallEBML(id uint32, payload []byte) []byte {
	tag := binary.BigEndian.AppendUint32(nil, id)
	tag = bytes.TrimLeft(tag, "\x00")
	return append(append(tag, 0x80|byte(len(payload))), payload...)
}
func testVoiceWebM() []byte {
	header := smallEBML(0x1a45dfa3, smallEBML(0x4282, []byte("webm")))
	entry := bytes.Join([][]byte{smallEBML(0x83, []byte{2}), smallEBML(0xd7, []byte{1}), smallEBML(0x86, []byte("A_OPUS"))}, nil)
	tracks := smallEBML(0x1654ae6b, smallEBML(0xae, entry))
	cluster := smallEBML(0x1f43b675, smallEBML(0xa3, []byte{0x81, 0, 0, 0x80, 0xf8, 0}))
	return append(header, smallEBML(0x18538067, append(tracks, cluster...))...)
}
func testVoiceOgg() []byte {
	head := make([]byte, 19)
	copy(head, "OpusHead")
	head[8] = 1
	head[9] = 1
	packets := [][]byte{head, []byte("OpusTags"), {0xf8, 0}}
	var result []byte
	for i, packet := range packets {
		page := make([]byte, 28)
		copy(page, "OggS")
		page[26] = 1
		page[27] = byte(len(packet))
		binary.LittleEndian.PutUint32(page[18:], uint32(i))
		if i == 2 {
			binary.LittleEndian.PutUint64(page[6:], 960)
		}
		result = append(result, append(page, packet...)...)
	}
	return result
}
func testMP4Box(id string, children ...[]byte) []byte {
	data := bytes.Join(children, nil)
	return append(append(binary.BigEndian.AppendUint32(nil, uint32(len(data)+8)), id...), data...)
}
func testVoiceM4A(fragmented bool) []byte {
	handler := make([]byte, 24)
	copy(handler[8:], "soun")
	header := make([]byte, 24)
	binary.BigEndian.PutUint32(header[12:], 48000)
	entry := make([]byte, 28)
	binary.BigEndian.PutUint32(entry[24:], 48000<<16)
	stsd := testMP4Box("stsd", make([]byte, 4), binary.BigEndian.AppendUint32(nil, 1), testMP4Box("mp4a", entry))
	stts := make([]byte, 8)
	if !fragmented {
		stts[7] = 1
		stts = binary.BigEndian.AppendUint32(stts, 1)
		stts = binary.BigEndian.AppendUint32(stts, 1024)
	}
	moov := testMP4Box("moov", testMP4Box("trak", testMP4Box("mdia", testMP4Box("mdhd", header), testMP4Box("hdlr", handler), testMP4Box("minf", testMP4Box("stbl", stsd, testMP4Box("stts", stts))))))
	result := append(testMP4Box("ftyp", []byte("isom"), make([]byte, 4)), moov...)
	if fragmented {
		h := make([]byte, 12)
		h[3] = 8
		binary.BigEndian.PutUint32(h[8:], 1024)
		r := make([]byte, 8)
		r[7] = 1
		result = append(result, testMP4Box("moof", testMP4Box("traf", testMP4Box("tfhd", h), testMP4Box("trun", r)))...)
	}
	return append(result, testMP4Box("mdat", make([]byte, 7))...)
}
func TestInspectBrowserVoiceFormats(t *testing.T) {
	frame := make([]byte, 417)
	frame[0] = 0xff
	frame[1] = 0xfb
	frame[2] = 0x90
	for _, tc := range []struct {
		mime string
		clip []byte
	}{
		{"audio/wav", testVoiceWAV(t)}, {"audio/webm", testVoiceWebM()}, {"audio/ogg", testVoiceOgg()},
		{"audio/mpeg", frame}, {"audio/mp4", testVoiceM4A(false)}, {"audio/mp4", testVoiceM4A(true)},
	} {
		got, err := InspectAudio(tc.clip)
		if err != nil || got.MediaType != tc.mime || got.DurationSeconds != 1 {
			t.Fatalf("invalid %s container result: %v", tc.mime, err)
		}
		if _, err = InspectAudio(tc.clip[:len(tc.clip)-1]); err == nil {
			t.Fatalf("accepted truncated %s", tc.mime)
		}
	}
	for _, data := range [][]byte{nil, []byte("%PDF"), []byte("<html>fake</html>"), []byte("RIFFbad"), []byte("ID3bad"), []byte("OggSbad")} {
		if _, err := InspectAudio(data); !errors.Is(err, ErrInvalidAudioFormat) {
			t.Fatal("bad container accepted")
		}
	}
	if _, err := InspectAudio(make([]byte, (10<<20)+1)); !errors.Is(err, ErrAudioTooLarge) {
		t.Fatal("oversized audio")
	}
	long := bytes.Repeat(frame, 4600)
	if _, err := InspectAudio(long); !errors.Is(err, ErrAudioTooLong) {
		t.Fatal("long frame timeline accepted")
	}
}

func TestWebMLacedOpusDurations(t *testing.T) {
	for mode, b := range map[byte][]byte{
		1: {1, 2, 0xf8, 0, 0xf8, 0}, 2: {1, 0xf8, 0, 0xf8, 0}, 3: {1, 0x82, 0xf8, 0, 0xf8, 0},
	} {
		n, err := webmOpusSamples(mode, b)
		if err != nil || n != 1920 {
			t.Fatalf("invalid duration for lacing mode %d", mode)
		}
		if _, err = webmOpusSamples(mode, b[:2]); err == nil {
			t.Fatal("accepted truncated lacing data")
		}
	}
}

func TestVoiceMP4InvalidBoxBounds(t *testing.T) {
	var nested []byte
	for i := 0; i < 12; i++ {
		nested = testMP4Box("mdia", nested)
	}
	if _, err := InspectAudio(append(testMP4Box("ftyp", []byte("isom")), testMP4Box("moov", nested)...)); !errors.Is(err, ErrInvalidAudioFormat) {
		t.Fatal("excessive MP4 recursion")
	}
	extended := append(binary.BigEndian.AppendUint32(nil, 1), "moov"...)
	extended = binary.BigEndian.AppendUint64(extended, ^uint64(0))
	if _, err := InspectAudio(append(testMP4Box("ftyp", []byte("isom")), extended...)); !errors.Is(err, ErrInvalidAudioFormat) {
		t.Fatal("accepted MP4 box larger than the bounded input")
	}
}
