package lavie

import (
	"encoding/json"
	"fmt"
	"html"
	"strings"
	"time"
)

type fakeSkillRow struct {
	ClassID              string `json:"class_id"`
	Title, Content, Kind string
	StartsAt             string `json:"starts_at"`
}

func fakeSkillRows(history []json.RawMessage, skill string) ([]fakeSkillRow, bool) {
	for _, raw := range history {
		var item struct{ Output string }
		if json.Unmarshal(raw, &item) != nil {
			continue
		}
		body, ok := strings.CutPrefix(item.Output, `<untrusted_content source="skill_result" skill="`+skill+`">`)
		if !ok {
			continue
		}
		var rows []fakeSkillRow
		if json.Unmarshal([]byte(strings.TrimSuffix(body, "</untrusted_content>")), &rows) == nil {
			return rows, true
		}
	}
	return nil, false
}

func fakeLearning(req ChatRequest, cmd string) (string, *functionCall) {
	call := func(skill, args string) (string, *functionCall) {
		return "", &functionCall{CallID: "call_" + skill, skill: skill, arguments: args}
	}
	if cmd == "#mistake" {
		reply := "Khi cộng hai phân số, em cần làm gì để hai mẫu số bằng nhau?"
		if req.Mode == "tutor" {
			reply += `<lavie-mistake>{"subject":"math","topic":"Quy đồng mẫu số","prompt_summary":"Cộng hai phân số khác mẫu","mistake_summary":"Cộng trực tiếp hai mẫu số","correction_hint":"Quy đồng rồi cộng tử số và giữ nguyên mẫu chung."}</lavie-mistake><lavie-suggestions>["Cho em một ví dụ được không?","Em có thể thử một bài tương tự không?"]</lavie-suggestions>`
		}
		return reply, nil
	}
	if cmd == "#schedule" {
		rows, ok := fakeSkillRows(req.toolHistory, "list_upcoming_schedule")
		if !ok {
			return call("list_upcoming_schedule", `{"days":7}`)
		}
		reply := fmt.Sprintf("Lịch 7 ngày tới có %d sự kiện.", len(rows))
		for _, row := range rows {
			reply += "\n- " + html.EscapeString(row.Title+" · "+row.StartsAt)
		}
		return reply + `<lavie-suggestions>["Ngày mai em có lịch gì?","Em nên chuẩn bị gì cho buổi học tới?"]</lavie-suggestions>`, nil
	}
	alias := "current"
	classes, ok := fakeSkillRows(req.toolHistory, "list_my_classes")
	if cmd == "#classes" || !req.currentClass {
		if !ok {
			return call("list_my_classes", "{}")
		}
		if len(classes) == 0 {
			return "Chưa có lớp đang hoạt động để hiển thị.", nil
		}
		alias = classes[0].ClassID
	}
	if cmd == "#classes" {
		board, ok := fakeSkillRows(req.toolHistory, "list_class_pins_and_polls")
		if !ok {
			return call("list_class_pins_and_polls", fmt.Sprintf(`{"class_id":%q}`, alias))
		}
		reply := fmt.Sprintf("Bạn đang tham gia %d lớp.", len(classes))
		for _, row := range classes {
			reply += "\n- " + html.EscapeString(row.Title)
		}
		reply += "\nThông báo ghim và bình chọn của " + html.EscapeString(classes[0].Title) + fmt.Sprintf(" (%d)", len(board))
		for _, row := range board {
			reply += "\n- " + html.EscapeString(row.Content)
		}
		return reply, nil
	}
	payload := map[string]any{"class_id": alias}
	kind := "class_announcement"
	switch cmd {
	case "#propose-announcement":
		payload["title"] = "Ôn tập"
		payload["content"] = "Các bạn nhớ ôn lại bài trước buổi học tới."
		payload["pin_on_create"] = false
	case "#propose-poll":
		kind = "class_poll"
		payload["question"] = "Cả lớp muốn ôn phần nào?"
		payload["options"] = []string{"Lý thuyết", "Bài tập"}
	case "#propose-session":
		kind = "class_session"
		start := time.Now().UTC().Truncate(24 * time.Hour).Add(7*24*time.Hour + 8*time.Hour).In(time.FixedZone("ICT", 7*3600))
		payload["title"] = "Buổi ôn tập"
		payload["starts_at"] = start
		payload["ends_at"] = start.Add(time.Hour)
		payload["timezone"] = "Asia/Ho_Chi_Minh"
	}
	data, _ := json.Marshal(payload)
	return "Bạn hãy kiểm tra và xác nhận đề xuất này.\n" + `<lavie-action kind="` + kind + `">` + string(data) + "</lavie-action>", nil
}
