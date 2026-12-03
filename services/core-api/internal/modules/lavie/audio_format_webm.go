package lavie

import (
	"encoding/binary"
	"math"
)

// EBML IDs retain their size marker; values and element sizes remove it.
func ebmlInt(data []byte, id bool) (num uint64, width int, unknown bool) {
	if len(data) == 0 || data[0] == 0 {
		return 0, 0, false
	}
	mask := byte(0x80)
	for data[0]&mask == 0 {
		width++
		mask >>= 1
	}
	width++
	if width > len(data) || (id && width > 4) {
		return 0, 0, false
	}
	num = uint64(data[0] &^ mask)
	for _, b := range data[1:width] {
		num = num<<8 | uint64(b)
	}
	unknown = num == (uint64(1)<<(7*width))-1
	if id {
		num |= uint64(mask) << (8 * (width - 1))
	}
	return
}
func unsignedEBML(data []byte) (uint64, error) {
	if len(data) == 0 || len(data) > 8 {
		return 0, ErrInvalidAudioFormat
	}
	n := uint64(0)
	for _, b := range data {
		n = n<<8 | uint64(b)
	}
	return n, nil
}

type webmTimeline struct {
	doc, opus, hasBlock           bool
	tracks                        int
	track                         uint64
	scale, cluster                uint64
	declared, lastEnd, firstStart float64
	samples                       int
}

func webmDuration(data []byte) (float64, error) {
	m := webmTimeline{scale: 1_000_000}
	if err := m.elements(data, 0); err != nil {
		return 0, err
	}
	if !m.doc || !m.opus || !m.hasBlock || m.tracks != 1 || m.track == 0 {
		return 0, ErrInvalidAudioFormat
	}
	return max(m.declared*float64(m.scale)/1e9, m.lastEnd-m.firstStart, float64(m.samples)/48000), nil
}
func (m *webmTimeline) elements(b []byte, depth int) error {
	if depth > 12 {
		return ErrInvalidAudioFormat
	}
	for len(b) > 0 {
		id, tagW, _ := ebmlInt(b, true)
		size, w, unknown := ebmlInt(b[tagW:], false)
		if tagW == 0 || w == 0 {
			return ErrInvalidAudioFormat
		}
		b = b[tagW+w:]
		if unknown {
			if id != 0x18538067 && id != 0x1f43b675 {
				return ErrInvalidAudioFormat
			}
			// Unknown-sized segments and clusters are normal in MediaRecorder
			// streams. Walk their siblings at the same level.
			if id == 0x1f43b675 {
				m.cluster = 0
			}
			continue
		}
		if size > uint64(len(b)) {
			return ErrInvalidAudioFormat
		}
		field := b[:size]
		b = b[size:]
		var err error
		switch id {
		case 0x1a45dfa3, 0x18538067, 0x1549a966, 0x1654ae6b, 0xae, 0xa0:
			err = m.elements(field, depth+1)
		case 0x1f43b675:
			m.cluster = 0
			err = m.elements(field, depth+1)
		case 0x4282:
			m.doc = string(field) == "webm"
		case 0x2ad7b1:
			m.scale, err = unsignedEBML(field)
			if m.scale == 0 || m.scale > 1e9 {
				return ErrInvalidAudioFormat
			}
		case 0x4489:
			switch len(field) {
			case 4:
				m.declared = float64(math.Float32frombits(binary.BigEndian.Uint32(field)))
			case 8:
				m.declared = math.Float64frombits(binary.BigEndian.Uint64(field))
			default:
				return ErrInvalidAudioFormat
			}
			if math.IsNaN(m.declared) || m.declared < 0 {
				return ErrInvalidAudioFormat
			}
		case 0x83:
			v, err := unsignedEBML(field)
			if err != nil || v != 2 {
				return ErrInvalidAudioFormat
			}
			m.tracks++
		case 0xd7:
			m.track, err = unsignedEBML(field)
		case 0x86:
			m.opus = string(field) == "A_OPUS"
		case 0xe7:
			m.cluster, err = unsignedEBML(field)
		case 0xa3, 0xa1:
			err = m.block(field)
		}
		if err != nil {
			return err
		}
	}
	return nil
}
func (m *webmTimeline) block(b []byte) error {
	track, w, _ := ebmlInt(b, false)
	if !m.opus || w == 0 || track != m.track || len(b) <= w+3 {
		return ErrInvalidAudioFormat
	}
	relative := int16(binary.BigEndian.Uint16(b[w:]))
	start := (float64(m.cluster) + float64(relative)) * float64(m.scale) / 1e9
	lace := (b[w+2] >> 1) & 3
	packets := b[w+3:]
	n, err := webmOpusSamples(lace, packets)
	if err != nil {
		return err
	}
	m.samples += n
	if m.samples > 120*48000 {
		return ErrAudioTooLong
	}
	if !m.hasBlock {
		m.firstStart = start
	}
	m.hasBlock = true
	m.firstStart = min(m.firstStart, start)
	m.lastEnd = max(m.lastEnd, start+float64(n)/48000)
	return nil
}

// A block can lace up to 256 packets. Delimit every packet before reading
// its Opus TOC so packet count and duration stay independent of timestamps.
func webmOpusSamples(lace byte, b []byte) (int, error) {
	if lace == 0 {
		return opusSamples(b)
	}
	if len(b) < 2 {
		return 0, ErrInvalidAudioFormat
	}
	count := 1 + int(b[0])
	b = b[1:]
	var sizes [256]int
	switch lace {
	case 1: // Xiph sizes.
		for i := 0; i < count-1; i++ {
			for {
				if len(b) == 0 {
					return 0, ErrInvalidAudioFormat
				}
				v := int(b[0])
				b = b[1:]
				sizes[i] += v
				if v < 255 {
					break
				}
			}
		}
	case 2:
		if len(b)%count != 0 {
			return 0, ErrInvalidAudioFormat
		}
		for i := 0; i < count-1; i++ {
			sizes[i] = len(b) / count
		}
	case 3: // EBML encodes the first size, then signed size differences.
		for i := 0; i < count-1; i++ {
			u, w, _ := ebmlInt(b, false)
			if w == 0 {
				return 0, ErrInvalidAudioFormat
			}
			b = b[w:]
			v := int64(u)
			if i > 0 {
				v += int64(sizes[i-1]) - ((int64(1) << (7*w - 1)) - 1)
			}
			if v <= 0 || v > int64(len(b)) {
				return 0, ErrInvalidAudioFormat
			}
			sizes[i] = int(v)
		}
	}
	samples := 0
	for i := 0; i < count; i++ {
		n := sizes[i]
		if i == count-1 {
			n = len(b)
		}
		if n == 0 || n > len(b) {
			return 0, ErrInvalidAudioFormat
		}
		k, err := opusSamples(b[:n])
		if err != nil {
			return 0, err
		}
		samples += k
		b = b[n:]
	}
	return samples, nil
}
