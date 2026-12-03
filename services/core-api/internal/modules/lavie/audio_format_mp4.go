package lavie

import (
	"encoding/binary"
	"math"
)

// The browser emits either a movie sample table or movie fragments. Read the
// sample timelines in both variants; an ftyp brand alone is not an audio track.
func mp4Boxes(data []byte, visit func(string, []byte) error) error {
	for len(data) > 0 {
		if len(data) < 8 {
			return ErrInvalidAudioFormat
		}
		size := uint64(binary.BigEndian.Uint32(data))
		header := 8
		if size == 1 {
			if len(data) < 16 {
				return ErrInvalidAudioFormat
			}
			size = binary.BigEndian.Uint64(data[8:])
			header = 16
		} else if size == 0 {
			size = uint64(len(data))
		}
		if size < uint64(header) || size > uint64(len(data)) {
			return ErrInvalidAudioFormat
		}
		if err := visit(string(data[4:8]), data[header:size]); err != nil {
			return err
		}
		data = data[size:]
	}
	return nil
}

type mp4Timeline struct {
	audio, media    bool
	tracks          int
	scale, fallback uint32
	ticks, samples  uint64
	aacRate         uint32
	declared        float64
}

func mp4Duration(data []byte) (float64, error) {
	var movie mp4Timeline
	err := mp4Boxes(data, func(id string, b []byte) error {
		switch id {
		case "moov":
			return movie.metadata(b, 0)
		case "moof":
			return mp4Boxes(b, func(id string, p []byte) error {
				if id == "traf" {
					return movie.fragment(p)
				}
				return nil
			})
		case "mdat":
			movie.media = movie.media || len(b) > 0
		}
		return nil
	})
	if err != nil {
		return 0, err
	}
	if movie.tracks != 1 || !movie.audio || !movie.media || movie.scale == 0 || movie.ticks == 0 || movie.aacRate == 0 {
		return 0, ErrInvalidAudioFormat
	}
	// Browser AAC-LC uses up to 1024 samples per access unit. Comparing its
	// sample count also bounds inputs that falsify their container clock.
	return max(movie.declared, float64(movie.ticks)/float64(movie.scale), float64(movie.samples)*1024/float64(movie.aacRate)), nil
}
func (m *mp4Timeline) metadata(data []byte, depth int) error {
	if depth > 7 {
		return ErrInvalidAudioFormat
	}
	return mp4Boxes(data, func(id string, b []byte) error {
		switch id {
		case "trak":
			m.tracks++
			if m.tracks > 1 {
				return ErrInvalidAudioFormat
			}
			return m.metadata(b, depth+1)
		case "mdia", "minf", "stbl", "mvex":
			return m.metadata(b, depth+1)
		case "hdlr":
			if len(b) < 12 || string(b[8:12]) != "soun" {
				return ErrInvalidAudioFormat
			}
			m.audio = true
		case "mdhd":
			if m.scale != 0 || len(b) < 20 {
				return ErrInvalidAudioFormat
			}
			var d uint64
			if b[0] == 1 {
				if len(b) < 32 {
					return ErrInvalidAudioFormat
				}
				m.scale = binary.BigEndian.Uint32(b[20:])
				d = binary.BigEndian.Uint64(b[24:])
				if d == math.MaxUint64 {
					d = 0
				}
			} else if b[0] == 0 {
				m.scale = binary.BigEndian.Uint32(b[12:])
				d = uint64(binary.BigEndian.Uint32(b[16:]))
				if d == math.MaxUint32 {
					d = 0
				}
			} else {
				return ErrInvalidAudioFormat
			}
			if m.scale == 0 {
				return ErrInvalidAudioFormat
			}
			m.declared = float64(d) / float64(m.scale)
		case "stts":
			if len(b) < 8 {
				return ErrInvalidAudioFormat
			}
			n := uint64(binary.BigEndian.Uint32(b[4:]))
			if n*8 != uint64(len(b)-8) {
				return ErrInvalidAudioFormat
			}
			for b = b[8:]; len(b) > 0; b = b[8:] {
				if err := m.add(binary.BigEndian.Uint32(b), binary.BigEndian.Uint32(b[4:])); err != nil {
					return err
				}
			}
		case "stsd":
			if len(b) < 8 || binary.BigEndian.Uint32(b[4:]) != 1 {
				return ErrInvalidAudioFormat
			}
			return mp4Boxes(b[8:], func(codec string, entry []byte) error {
				if codec != "mp4a" || len(entry) < 28 || m.aacRate != 0 {
					return ErrInvalidAudioFormat
				}
				m.aacRate = binary.BigEndian.Uint32(entry[24:]) >> 16
				if m.aacRate < 7350 || m.aacRate > 96000 {
					return ErrInvalidAudioFormat
				}
				return nil
			})
		case "trex":
			if len(b) < 24 {
				return ErrInvalidAudioFormat
			}
			m.fallback = binary.BigEndian.Uint32(b[12:])
		}
		return nil
	})
}
func (m *mp4Timeline) add(n, delta uint32) error {
	if n == 0 || delta == 0 || uint64(n)+m.samples > 10_000_000 {
		return ErrInvalidAudioFormat
	}
	m.samples += uint64(n)
	v := uint64(n) * uint64(delta)
	if math.MaxUint64-m.ticks < v {
		return ErrInvalidAudioFormat
	}
	m.ticks += v
	if m.scale != 0 && m.ticks > uint64(m.scale)*120 {
		return ErrAudioTooLong
	}
	return nil
}
func (m *mp4Timeline) fragment(data []byte) error {
	fallback := m.fallback
	return mp4Boxes(data, func(id string, b []byte) error {
		switch id {
		case "tfhd":
			if len(b) < 8 {
				return ErrInvalidAudioFormat
			}
			flags := binary.BigEndian.Uint32(b) & 0xffffff
			pos := 8
			if flags&1 != 0 {
				pos += 8
			}
			if flags&2 != 0 {
				pos += 4
			}
			if flags&8 != 0 {
				if pos+4 > len(b) {
					return ErrInvalidAudioFormat
				}
				fallback = binary.BigEndian.Uint32(b[pos:])
			}
		case "trun":
			if len(b) < 8 {
				return ErrInvalidAudioFormat
			}
			flags := binary.BigEndian.Uint32(b) & 0xffffff
			n := binary.BigEndian.Uint32(b[4:])
			pos := 8
			if flags&1 != 0 {
				pos += 4
			}
			if flags&4 != 0 {
				pos += 4
			}
			stride := 0
			for _, mask := range []uint32{0x100, 0x200, 0x400, 0x800} {
				if flags&mask != 0 {
					stride += 4
				}
			}
			if uint64(pos)+uint64(stride)*uint64(n) != uint64(len(b)) {
				return ErrInvalidAudioFormat
			}
			if flags&0x100 == 0 {
				return m.add(n, fallback)
			}
			for ; n > 0; n-- {
				if err := m.add(1, binary.BigEndian.Uint32(b[pos:])); err != nil {
					return err
				}
				pos += stride
			}
		}
		return nil
	})
}
