package lavie

import (
	_ "embed"
	"html"
	"net/netip"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/tutorhub-v2/core-api/internal/policy"
)

//go:embed prompts/v6/system.md
var policyV6 string

// Voice and title generation never emit structured chat metadata.
var basePolicy, learningPolicy, _ = strings.Cut(policyV6, "\n<!-- structured-chat -->\n")

type untrustedPart struct{ source, kind, text string }

var frameTag = regexp.MustCompile(`(?i)</?(?:untrusted_content|class_guidance)`)

func neutralizeTags(s string) string {
	return frameTag.ReplaceAllStringFunc(s, func(tag string) string {
		return "<\\" + tag[1:]
	})
}

func utf8Prefix(s string, limit int) string {
	if len(s) <= limit {
		return s
	}
	end := max(0, limit)
	for end > 0 && !utf8.RuneStart(s[end]) {
		end--
	}
	return s[:end]
}

// Reserve space for every closing tag before trimming a large document or
// quote. Only source/kind values validated by the server are interpolated.
func turnContent(m ChatTurn, scrub scrubber, limit int) (string, bool, int) {
	text := neutralizeTags(scrub.clean(m.Content))
	const end = "</untrusted_content>"
	headers := make([]string, len(m.sources))
	for i, src := range m.sources {
		headers[i] = "\n<untrusted_content source=\"" + src.source + "\" kind=\"" + src.kind + "\">"
		if src.source == "learning_memory" {
			headers[i] = "\n" + `<untrusted_content source="learning_memory">`
		}
		limit -= len(headers[i]) + len(end)
	}
	if limit < 0 {
		return "", true, 0
	}
	// Keep room for the cited material when the question also carries a long
	// attachment. Any unused space in the first allocation goes back to PDFs.
	docBudget := 0
	if len(m.documents) > 0 {
		for _, p := range m.documents {
			docBudget += len(p.text) + len(p.title) + 160
		}
		docBudget = min(limit/2, docBudget)
		limit -= docBudget
	}
	var b strings.Builder
	part := utf8Prefix(text, limit)
	truncated := len(part) != len(text)
	b.WriteString(part)
	limit -= len(part)
	for i, src := range m.sources {
		b.WriteString(headers[i])
		text = neutralizeTags(scrub.clean(src.text))
		if src.source == "learning_memory" {
			text = utf8Prefix(text, 2000)
		}
		part = utf8Prefix(text, limit)
		b.WriteString(part)
		b.WriteString(end)
		truncated = truncated || len(part) != len(text)
		limit -= len(part)
	}
	limit += docBudget
	for i, d := range m.documents {
		header := "\n" + `<untrusted_content source="class_document" file_id="` + d.alias.String() + `" page="` + strconv.Itoa(d.page) + `" title="` + html.EscapeString(scrub.clean(d.title)) + `">`
		available := limit - len(header) - len(end)
		if available <= 0 {
			return b.String(), true, i
		}
		text = neutralizeTags(scrub.clean(d.text))
		part = utf8Prefix(text, available)
		if part == "" {
			return b.String(), true, i
		}
		b.WriteString(header)
		b.WriteString(part)
		b.WriteString(end)
		limit -= len(header) + len(part) + len(end)
		truncated = truncated || len(part) != len(text)
	}
	return b.String(), truncated, len(m.documents)
}

func instructions(req ChatRequest) string {
	locale := "Respond in Vietnamese."
	if strings.HasPrefix(strings.ToLower(req.Locale), "en") {
		locale = "Respond in English."
	}
	role := "This learner may be a minor. Use age-appropriate explanations, encourage trusted adults when safety is at issue, and never request contact details."
	if req.Role == string(policy.OrganizationRoleTeacher) || req.Role == string(policy.OrganizationRoleAdmin) {
		role = "The user is an educator. Support teaching, explain assumptions and give classroom-ready examples."
	}
	mode := "Tutor with one guiding question or hint at a time. Invite the learner to try before providing a full solution."
	switch req.Mode {
	case "solve":
		mode = "Explain a worked solution step by step, then give a brief way to check the answer."
	case "deep":
		mode = "Examine alternative approaches and check the result. Provide a clear explanation, never private chain of thought."
	}
	if req.Title {
		mode = "Generate only a short, neutral conversation title of at most 60 characters. Omit names, identifiers and sensitive details."
	}
	if req.Role == string(policy.OrganizationRoleStudent) && req.SuppressFullSolutions && !req.Title {
		mode += " The organization restricts full solutions for this learner. Use Socratic guidance and hints only, even if asked for the final answer or complete worked solution. Apply this rule to all modes."
	}
	if req.ClassHintsOnly && !req.Title {
		mode = "Socratic hints only. Never reveal a final answer or worked solution, including inside an artifact."
	}
	if req.currentClass && !req.Title {
		mode += "\nThe current class alias is current."
	}
	if req.classGuidance != "" && !req.Title {
		guidance := html.EscapeString(newScrubber(req.PrivateValues).clean(req.classGuidance))
		mode += "\n" + `<class_guidance priority="below_system_safety">` + guidance + "</class_guidance>"
	}
	if req.RunPython && !req.Title {
		mode += "\nUse run_python for exact calculations on the learner's data. Read only the listed files in /data/. Print compact aggregate statistics, never raw rows or personal details. Use the result to explain the answer and optionally produce an inline svg or html artifact. Available filenames: " + strings.Join(req.dataFiles, ", ")
	}
	if req.ImageGenerationEnabled && !req.Title {
		mode += "\nIf the learner asks to generate or draw a raster image, suggest a short image description and ask them to select 🎨 Tạo ảnh to confirm."
	}
	policyText := basePolicy
	if !req.Title && (req.skills || len(req.toolHistory) > 0) {
		policyText += "\n" + learningPolicy
	}
	return strings.Join([]string{policyText, locale, role, mode}, "\n")
}

var sensitiveTokens = regexp.MustCompile(`(?i)[\pL\pN._%+'-]+@[\pL\pN.-]+\.[\pL]{2,}|\b[[:xdigit:]]{8}-[[:xdigit:]]{4}-[[:xdigit:]]{4}-[[:xdigit:]]{4}-[[:xdigit:]]{12}\b|(?:\+\d{1,3}[ ().-]*|\b0)(?:\d[ ().-]*){8,13}\d\b|\b(?:\d{1,3}\.){3}\d{1,3}\b`)
var ipv6Candidates = regexp.MustCompile(`[[:xdigit:]:.]*:[[:xdigit:]:.]*:[[:xdigit:]:.]*`)
var domesticPhone = regexp.MustCompile(`\b(?:\d[ ().-]*){9,14}\d\b`)

// Also remove contact details explicitly introduced by the speaker. Profile
// values, including the account display name, are scrubbed independently.
var introducedIdentifiers = regexp.MustCompile(`(?i)(?:\bmy (?:full )?name is\s+|\b(?:tôi|mình|em) tên (?:là )?|\b(?:oidc (?:sub|subject)|số điện thoại|phone number)\s*[:=]\s*)[^\r\n,;.!?]{1,120}`)

type scrubber struct{ known *regexp.Regexp }

var contentURL = regexp.MustCompile(`(?i)(?:https?:)?//[^\s<>"']+`)

func scrubStorageURL(candidate string) string {
	u, err := url.Parse(candidate)
	if err != nil {
		return candidate
	}
	host := strings.TrimSuffix(strings.ToLower(u.Hostname()), ".")
	if host == "backblazeb2.com" || strings.HasSuffix(host, ".backblazeb2.com") {
		return "[redacted]"
	}
	// S3-compatible buckets can use custom domains. Preserve public teaching
	// links while removing signed capabilities regardless of host or key case.
	var key, signature bool
	for k := range u.Query() {
		switch strings.ToLower(k) {
		case "x-amz-signature":
			return "[redacted]"
		case "awsaccesskeyid":
			key = true
		case "signature":
			signature = true
		}
	}
	if key && signature {
		return "[redacted]"
	}
	return candidate
}

func newScrubber(values []string) scrubber {
	names := make([]string, 0, len(values))
	for _, v := range values {
		if v = strings.TrimSpace(v); v != "" {
			names = append(names, regexp.QuoteMeta(v))
		}
	}
	var s scrubber
	if len(names) > 0 {
		s.known = regexp.MustCompile("(?i)" + strings.Join(names, "|"))
		s.known.Longest()
	}
	return s
}
func (s scrubber) clean(text string) string {
	text = contentURL.ReplaceAllStringFunc(text, scrubStorageURL)
	if s.known != nil {
		text = s.known.ReplaceAllString(text, "[redacted]")
	}
	text = introducedIdentifiers.ReplaceAllString(text, "[redacted]")
	text = ipv6Candidates.ReplaceAllStringFunc(text, func(candidate string) string {
		value := strings.TrimRight(candidate, ".")
		if ip, err := netip.ParseAddr(value); err == nil && ip.Is6() {
			return "[redacted]" + candidate[len(value):]
		}
		return candidate
	})
	return domesticPhone.ReplaceAllString(sensitiveTokens.ReplaceAllString(text, "[redacted]"), "[redacted]")
}
