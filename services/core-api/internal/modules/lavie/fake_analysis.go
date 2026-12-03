package lavie

import (
	"encoding/json"
	"fmt"
	"html"
	"math"
	"strconv"
	"strings"
)

func fakeAnalysisReply(raw json.RawMessage) string {
	var output struct{ Output string }
	if json.Unmarshal(raw, &output) != nil {
		return "Không đọc được kết quả."
	}
	const start = `<untrusted_content source="tool_result">`
	record := strings.TrimSuffix(strings.TrimPrefix(output.Output, start), "</untrusted_content>")
	var result ToolResult
	if json.Unmarshal([]byte(record), &result) != nil || result.Status != "completed" {
		return "Chương trình chưa hoàn tất phép tính."
	}
	value := strings.NewReplacer("|", "\\|", "\n", " ", "\r", " ").Replace(html.EscapeString(utf8Prefix(result.Stdout, 256)))
	reply := "| Chỉ số | Giá trị |\n|---|---|\n| Kết quả | " + value + " |\n"
	magnitude, err := strconv.ParseFloat(strings.TrimSpace(result.Stdout), 64)
	if err != nil || math.IsInf(magnitude, 0) || math.IsNaN(magnitude) {
		magnitude = float64(len([]rune(result.Stdout)))
		value = fmt.Sprintf("%g ký tự kết quả", magnitude)
	}
	width := min(180.0, math.Abs(magnitude))
	return reply + fmt.Sprintf(`<lavie-artifact key="python-analysis" type="svg" title="Kết quả phân tích"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 60"><rect x="10" y="10" width="%g" height="16" fill="navy"/><text x="10" y="48">%s</text></svg></lavie-artifact>`, width, value)
}
