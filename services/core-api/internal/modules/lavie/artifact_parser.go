package lavie

import (
	"html"
	"regexp"
	"strings"
	"unicode"
	"unicode/utf8"
)

const (
	artifactOpen         = "<lavie-artifact"
	artifactClose        = "</lavie-artifact>"
	artifactContentLimit = 256 << 10
	artifactMessageLimit = 64 << 10
)

type artifactHeader struct {
	Key, Type, Title, Language string
}

type artifactSink interface {
	Text(string) error
	Fallback(language, body string) error
	Start(artifactHeader) error
	Body(string) error
	End(closed bool) error
}

type artifactMode uint8

const (
	artifactProse artifactMode = iota
	artifactOpening
	artifactBody
	artifactDegraded
)

// The provider can split a tag or a Unicode code point at any byte. Only the
// unmatched suffix crosses calls in prose or an accepted body.
type artifactParser struct {
	sink         artifactSink
	mode         artifactMode
	suffix       string
	utf8Tail     string
	header       strings.Builder
	quote        byte
	space        bool
	count        int
	fallback     strings.Builder
	fallbackFull bool
	language     string
}

func (p *artifactParser) Feed(delta string) error {
	if p.utf8Tail != "" {
		delta = p.utf8Tail + delta
		p.utf8Tail = ""
	}
	if strings.IndexByte(delta, 0) >= 0 {
		return ErrUnavailable
	}
	if !utf8.ValidString(delta) {
		for i := 0; i < len(delta); {
			if !utf8.FullRuneInString(delta[i:]) {
				p.utf8Tail = strings.Clone(delta[i:])
				delta = delta[:i]
				break
			}
			r, n := utf8.DecodeRuneInString(delta[i:])
			if r == utf8.RuneError && n == 1 {
				return ErrUnavailable
			}
			i += n
		}
	}
	if p.suffix != "" {
		delta = p.suffix + delta
		p.suffix = ""
	}
	for delta != "" {
		if p.mode == artifactOpening {
			var err error
			if delta, err = p.readOpening(delta); err != nil {
				return err
			}
			continue
		}
		marker := artifactOpen
		if p.mode != artifactProse {
			marker = artifactClose
		}
		i := strings.Index(delta, marker)
		if i < 0 {
			// All other HTML/JSX and comparisons are released immediately.
			n := min(len(delta), len(marker)-1)
			for n > 0 && !strings.HasSuffix(delta, marker[:n]) {
				n--
			}
			p.suffix = strings.Clone(delta[len(delta)-n:])
			return p.write(delta[:len(delta)-n])
		}
		if err := p.write(delta[:i]); err != nil {
			return err
		}
		delta = delta[i+len(marker):]
		if p.mode == artifactProse {
			p.mode = artifactOpening
		} else if err := p.endBody(true); err != nil {
			return err
		}
	}
	return nil
}

func (p *artifactParser) write(s string) error {
	if s == "" {
		return nil
	}
	switch p.mode {
	case artifactBody:
		return p.sink.Body(s)
	case artifactDegraded:
		if !p.fallbackFull {
			part := utf8Prefix(s, artifactMessageLimit-p.fallback.Len())
			p.fallback.WriteString(part)
			p.fallbackFull = len(part) < len(s)
		}
		return nil
	default:
		return p.sink.Text(s)
	}
}

func artifactSpace(c byte) bool {
	return c == ' ' || c == '\t' || c == '\r' || c == '\n'
}

func (p *artifactParser) readOpening(s string) (string, error) {
	if p.header.Len() == 0 && !artifactSpace(s[0]) && s[0] != '>' && s[0] != '/' {
		// A different element such as <lavie-artifact-edit>.
		p.mode = artifactProse
		return s, p.sink.Text(artifactOpen)
	}
	for i := 0; i < len(s); i++ {
		c := s[i]
		// A literal '<' is illegal in XML attributes. A well-formed header
		// with normalized spacing and bounded attributes fits well under 4 KiB.
		// Resume scanning for the closing tag even if a quote is missing.
		if c == '<' || (p.header.Len() > 4096 && utf8.RuneStart(c)) {
			p.mode = artifactDegraded
			p.fallback.WriteString(artifactOpen + p.header.String())
			p.clearOpening()
			return s[i:], nil
		}
		if p.quote == 0 {
			if c == '>' {
				h, valid := parseArtifactHeader(p.header.String())
				p.clearOpening()
				if valid && p.count < 4 {
					p.count++
					p.mode = artifactBody
					return s[i+1:], p.sink.Start(h)
				}
				p.mode = artifactDegraded
				p.language = h.Language
				if p.language == "" {
					p.language = h.Type
				}
				return s[i+1:], nil
			}
			if artifactSpace(c) {
				if !p.space {
					p.header.WriteByte(' ')
				}
				p.space = true
				continue
			}
			p.space = false
			if c == '\'' || c == '"' {
				p.quote = c
			}
		} else if c == p.quote {
			p.quote = 0
		}
		p.header.WriteByte(c)
	}
	return "", nil
}

func (p *artifactParser) clearOpening() {
	p.header.Reset()
	p.quote = 0
	p.space = false
}

func (p *artifactParser) endBody(closed bool) error {
	mode := p.mode
	p.mode = artifactProse
	if mode == artifactBody {
		return p.sink.End(closed)
	}
	body, language := p.fallback.String(), p.language
	p.fallback.Reset()
	p.fallbackFull = false
	p.language = ""
	return p.sink.Fallback(language, body)
}

func (p *artifactParser) Finish() error {
	suffix := p.suffix
	p.suffix = ""
	switch p.mode {
	case artifactOpening:
		p.mode = artifactDegraded
		p.fallback.WriteString(artifactOpen + p.header.String())
		p.clearOpening()
	}
	if err := p.write(suffix); err != nil {
		return err
	}
	if p.mode == artifactBody || p.mode == artifactDegraded {
		if err := p.endBody(false); err != nil {
			return err
		}
	}
	if p.utf8Tail != "" {
		return ErrUnavailable
	}
	return nil
}

var artifactKeyPattern = regexp.MustCompile(`^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$`)
var artifactLanguagePattern = regexp.MustCompile(`^[a-z0-9_+.#-]{1,32}$`)
var artifactAttribute = regexp.MustCompile(`^ (key|type|title|language) *= *(?:"([^"]*)"|'([^']*)')`)

func validArtifactHeader(h artifactHeader) bool {
	switch h.Type {
	case "html", "react", "svg", "mermaid", "markdown", "quiz":
	case "code":
		if h.Language == "" {
			return false
		}
	default:
		return false
	}
	return artifactKeyPattern.MatchString(h.Key) &&
		h.Title != "" && utf8.RuneCountInString(h.Title) <= 120 &&
		strings.IndexFunc(h.Title, unicode.IsControl) < 0 &&
		(h.Language == "" || artifactLanguagePattern.MatchString(h.Language))
}

func parseArtifactHeader(s string) (artifactHeader, bool) {
	var h artifactHeader
	seen := make(map[string]bool, 4)
	for s != "" && s != " " {
		m := artifactAttribute.FindStringSubmatch(s)
		if m == nil || seen[m[1]] {
			return h, false
		}
		s = s[len(m[0]):]
		seen[m[1]] = true
		value := m[2] + m[3]
		switch m[1] {
		case "key":
			h.Key = value
		case "title":
			h.Title = html.UnescapeString(value)
		case "type":
			h.Type = value
		case "language":
			h.Language = value
		}
	}
	return h, (!seen["language"] || h.Language != "") && validArtifactHeader(h)
}

// Pick a CommonMark fence longer than any matching run in the retained
// source. Reserve both fences before truncating, including at a UTF-8 edge.
func artifactFallback(language, body string, budget int) string {
	if !artifactLanguagePattern.MatchString(language) {
		language = ""
	}
	room := budget - 4 - len(language) // four newlines
	if room < 6 {
		return ""
	}
	var ticks, tildes, longestTicks, longestTildes, end int
	fenceChar, fenceSize := "`", 3
	for i := 0; i < len(body); i++ {
		switch body[i] {
		case '`':
			ticks++
			tildes = 0
		case '~':
			tildes++
			ticks = 0
		default:
			ticks, tildes = 0, 0
		}
		longestTicks = max(longestTicks, ticks)
		longestTildes = max(longestTildes, tildes)
		size := max(3, min(longestTicks, longestTildes)+1)
		if i+1+2*size > room {
			break
		}
		end = i + 1
		fenceSize = size
		fenceChar = "`"
		if longestTicks >= 3 && longestTildes < longestTicks {
			fenceChar = "~"
		}
	}
	body = utf8Prefix(body, end)
	fence := strings.Repeat(fenceChar, fenceSize)
	return "\n" + fence + language + "\n" + body + "\n" + fence + "\n"
}
