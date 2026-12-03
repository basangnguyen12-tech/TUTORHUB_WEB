package lavie

import (
	"bytes"
	"encoding/binary"
	"errors"
	"math"
)

var (
	ErrInvalidAudioFormat = errors.New("invalid audio format")
	ErrAudioTooLong       = errors.New("audio exceeds duration limit")
	ErrAudioTooLarge      = errors.New("audio exceeds size limit")
)

type AudioFormat struct {
	MediaType, Extension string
	DurationSeconds      int
}

func InspectAudio(data []byte) (AudioFormat, error) {
	if len(data) > 10<<20 {
		return AudioFormat{}, ErrAudioTooLarge
	}
	if len(data) < 4 {
		return AudioFormat{}, ErrInvalidAudioFormat
	}
	var format AudioFormat
	var duration float64
	var err error
	switch {
	case bytes.HasPrefix(data, []byte("RIFF")):
		format.MediaType, format.Extension = "audio/wav", "wav"
		duration, err = wavDuration(data)
	case bytes.HasPrefix(data, []byte("OggS")):
		format.MediaType, format.Extension = "audio/ogg", "ogg"
		duration, err = oggDuration(data)
	case binary.BigEndian.Uint32(data) == 0x1a45dfa3:
		format.MediaType, format.Extension = "audio/webm", "webm"
		duration, err = webmDuration(data)
	case len(data) >= 12 && string(data[4:8]) == "ftyp":
		format.MediaType, format.Extension = "audio/mp4", "m4a"
		duration, err = mp4Duration(data)
	default:
		format.MediaType, format.Extension = "audio/mpeg", "mp3"
		duration, err = mpegDuration(data)
	}
	if err != nil {
		return AudioFormat{}, err
	}
	if math.IsNaN(duration) || duration <= 0 {
		return AudioFormat{}, ErrInvalidAudioFormat
	}
	if duration > 120 {
		return AudioFormat{}, ErrAudioTooLong
	}
	format.DurationSeconds = int(math.Ceil(duration))
	return format, nil
}

func wavDuration(data []byte) (float64, error) {
	if len(data) < 44 || string(data[8:12]) != "WAVE" || int64(binary.LittleEndian.Uint32(data[4:]))+8 != int64(len(data)) {
		return 0, ErrInvalidAudioFormat
	}
	var bytesPerSec, audioBytes, alignment int
	for pos := 12; pos < len(data); {
		if len(data)-pos < 8 {
			return 0, ErrInvalidAudioFormat
		}
		id := string(data[pos : pos+4])
		n := int(binary.LittleEndian.Uint32(data[pos+4:]))
		pos += 8
		if n+(n&1) > len(data)-pos {
			return 0, ErrInvalidAudioFormat
		}
		b := data[pos : pos+n]
		switch id {
		case "fmt ":
			if len(b) < 16 || bytesPerSec != 0 {
				return 0, ErrInvalidAudioFormat
			}
			kind := binary.LittleEndian.Uint16(b)
			ch := int(binary.LittleEndian.Uint16(b[2:]))
			rate := int(binary.LittleEndian.Uint32(b[4:]))
			bytesPerSec = int(binary.LittleEndian.Uint32(b[8:]))
			alignment = int(binary.LittleEndian.Uint16(b[12:]))
			bits := int(binary.LittleEndian.Uint16(b[14:]))
			if (kind != 1 && kind != 3) || ch < 1 || ch > 8 || rate < 8000 || rate > 192000 || bits < 8 || bits > 64 || bits%8 != 0 || alignment != ch*bits/8 || bytesPerSec != rate*alignment {
				return 0, ErrInvalidAudioFormat
			}
		case "data":
			audioBytes += n
		}
		pos += n + (n & 1)
	}
	if bytesPerSec == 0 || audioBytes == 0 || audioBytes%alignment != 0 {
		return 0, ErrInvalidAudioFormat
	}
	return float64(audioBytes) / float64(bytesPerSec), nil
}

// Parse MPEG audio frame lengths, including variable-bitrate files. Metadata
// tags alone are not audio and never contribute to the measured duration.
func mpegDuration(b []byte) (float64, error) {
	if bytes.HasPrefix(b, []byte("ID3")) {
		if len(b) < 10 {
			return 0, ErrInvalidAudioFormat
		}
		n := 0
		for _, v := range b[6:10] {
			if v >= 128 {
				return 0, ErrInvalidAudioFormat
			}
			n = n*128 + int(v)
		}
		n += 10
		if b[3] == 4 && b[5]&16 != 0 {
			n += 10
		}
		if n > len(b) {
			return 0, ErrInvalidAudioFormat
		}
		b = b[n:]
	}
	var samples int
	var firstRate int
	for len(b) > 0 {
		if len(b) == 128 && string(b[:3]) == "TAG" {
			break
		}
		if len(b) < 4 || b[0] != 0xff || b[1]&0xe0 != 0xe0 {
			return 0, ErrInvalidAudioFormat
		}
		version, layer := int(b[1]>>3&3), int(b[1]>>1&3)
		rateCode, k := int(b[2]>>2&3), int(b[2]>>4)
		if version == 1 || layer == 0 || rateCode == 3 || k == 0 || k == 15 {
			return 0, ErrInvalidAudioFormat
		}
		rate := []int{44100, 48000, 32000}[rateCode]
		samp := 1152
		var rates [15]int
		switch {
		case version == 3 && layer == 3:
			rates = [15]int{0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448}
		case version == 3 && layer == 2:
			rates = [15]int{0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384}
		case version == 3:
			rates = [15]int{0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320}
		case layer == 3:
			rates = [15]int{0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256}
		default:
			rates = [15]int{0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160}
		}
		if version == 2 {
			rate /= 2
		} else if version == 0 {
			rate /= 4
		}
		if layer == 3 {
			samp = 384
		} else if layer == 1 && version != 3 {
			samp = 576
		}
		padding := int(b[2] >> 1 & 1)
		frame := (samp/8)*rates[k]*1000/rate + padding
		if layer == 3 {
			frame = (12*rates[k]*1000/rate + padding) * 4
		}
		if frame < 4 || frame > len(b) || (firstRate != 0 && firstRate != rate) {
			return 0, ErrInvalidAudioFormat
		}
		firstRate = rate
		samples += samp
		if samples > rate*120 {
			return 0, ErrAudioTooLong
		}
		b = b[frame:]
	}
	if samples == 0 {
		return 0, ErrInvalidAudioFormat
	}
	return float64(samples) / float64(firstRate), nil
}

// Opus packets declare their frame size in the table of contents. Count the
// samples as well as checking container timestamps, which can be forged.
func opusSamples(packet []byte) (int, error) {
	if len(packet) < 1 {
		return 0, ErrInvalidAudioFormat
	}
	toc := int(packet[0])
	cfg := toc >> 3
	var samples int
	switch {
	case cfg >= 16:
		samples = 120 << (cfg & 3)
	case cfg >= 12:
		samples = 480 << (cfg & 1)
	case cfg&3 == 3:
		samples = 2880
	default:
		samples = 480 << (cfg & 3)
	}
	count := 1
	switch toc & 3 {
	case 1, 2:
		count = 2
	case 3:
		if len(packet) < 2 {
			return 0, ErrInvalidAudioFormat
		}
		count = int(packet[1] & 63)
	}
	if count < 1 || count*samples > 5760 {
		return 0, ErrInvalidAudioFormat
	}
	return samples * count, nil
}

func oggDuration(b []byte) (float64, error) {
	var serial, seq uint32
	var endGranule uint64
	var packet []byte
	var packets, samples, preSkip, rate, vorbisBlock int
	var vorbis bool
	for len(b) > 0 {
		if len(b) < 27 || string(b[:4]) != "OggS" || b[4] != 0 {
			return 0, ErrInvalidAudioFormat
		}
		n := int(b[26])
		if len(b) < 27+n {
			return 0, ErrInvalidAudioFormat
		}
		if seq == 0 {
			serial = binary.LittleEndian.Uint32(b[14:])
		}
		if binary.LittleEndian.Uint32(b[14:]) != serial || binary.LittleEndian.Uint32(b[18:]) != seq || (b[5]&1 != 0) != (len(packet) > 0) {
			return 0, ErrInvalidAudioFormat
		}
		seq++
		granule := binary.LittleEndian.Uint64(b[6:])
		if granule != math.MaxUint64 {
			if granule < endGranule {
				return 0, ErrInvalidAudioFormat
			}
			endGranule = granule
		}
		cursor := 27 + n
		for _, size := range b[27:cursor] {
			stop := cursor + int(size)
			if stop > len(b) || len(packet)+int(size) > 1<<20 {
				return 0, ErrInvalidAudioFormat
			}
			packet = append(packet, b[cursor:stop]...)
			cursor = stop
			if size == 255 {
				continue
			}
			switch {
			case packets == 0:
				switch {
				case len(packet) >= 19 && string(packet[:8]) == "OpusHead":
					rate = 48000
					preSkip = int(binary.LittleEndian.Uint16(packet[10:]))
				case len(packet) >= 30 && string(packet[:7]) == "\x01vorbis":
					vorbis = true
					rate = int(binary.LittleEndian.Uint32(packet[12:]))
					small, large := packet[28]&15, packet[28]>>4
					if rate < 8000 || rate > 192000 || small < 6 || large > 13 || small > large {
						return 0, ErrInvalidAudioFormat
					}
					vorbisBlock = 1 << large
				default:
					return 0, ErrInvalidAudioFormat
				}
			case packets == 1 && !vorbis:
				if !bytes.HasPrefix(packet, []byte("OpusTags")) {
					return 0, ErrInvalidAudioFormat
				}
			case vorbis && (packets == 1 || packets == 2):
				if len(packet) < 7 || packet[0] != byte(2*packets+1) || string(packet[1:7]) != "vorbis" {
					return 0, ErrInvalidAudioFormat
				}
			case !vorbis:
				n, err := opusSamples(packet)
				if err != nil {
					return 0, err
				}
				samples += n
			}
			packets++
			packet = packet[:0]
		}
		b = b[cursor:]
	}
	if len(packet) != 0 || packets < 3 || rate == 0 || endGranule <= uint64(preSkip) {
		return 0, ErrInvalidAudioFormat
	}
	if endGranule > uint64(120*rate+preSkip) {
		return 0, ErrAudioTooLong
	}
	// Opus permits the final packet to be trimmed. The final granule cannot
	// hide additional complete packets.
	if !vorbis && (samples < int(endGranule) || samples-int(endGranule) >= 5760) {
		return 0, ErrInvalidAudioFormat
	}
	duration := float64(endGranule-uint64(preSkip)) / float64(rate)
	if vorbis {
		if packets < 4 {
			return 0, ErrInvalidAudioFormat
		}
		// The long-block overlap bounds decoded samples even if the final
		// granule was forged. Reserve conservatively until provider settlement.
		duration = max(duration, float64(packets-3)*float64(vorbisBlock/2)/float64(rate))
	}
	return duration, nil
}
