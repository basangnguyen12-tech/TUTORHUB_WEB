package lavie

import (
	_ "embed"
	"net/netip"
	"regexp"
	"strings"

	"github.com/tutorhub-v2/core-api/internal/policy"
)

//go:embed prompts/v1/system.md
var basePolicy string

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
	return strings.Join([]string{basePolicy, locale, role, mode}, "\n")
}

var sensitiveTokens = regexp.MustCompile(`(?i)[\pL\pN._%+'-]+@[\pL\pN.-]+\.[\pL]{2,}|\b[[:xdigit:]]{8}-[[:xdigit:]]{4}-[[:xdigit:]]{4}-[[:xdigit:]]{4}-[[:xdigit:]]{12}\b|(?:\+\d{1,3}[ ().-]*|\b0)(?:\d[ ().-]*){8,13}\d\b|\b(?:\d{1,3}\.){3}\d{1,3}\b`)
var ipv6Candidates = regexp.MustCompile(`[[:xdigit:]:.]*:[[:xdigit:]:.]*:[[:xdigit:]:.]*`)
var domesticPhone = regexp.MustCompile(`\b(?:\d[ ().-]*){9,14}\d\b`)

// Also remove contact details explicitly introduced by the speaker. Profile
// values, including the account display name, are scrubbed independently.
var introducedIdentifiers = regexp.MustCompile(`(?i)(?:\bmy (?:full )?name is\s+|\b(?:tôi|mình|em) tên (?:là )?|\b(?:oidc (?:sub|subject)|số điện thoại|phone number)\s*[:=]\s*)[^\r\n,;.!?]{1,120}`)

type scrubber struct{ known *regexp.Regexp }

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
