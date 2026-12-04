package lavie

import (
	"encoding/json"
	"strings"
)

var readSchemas = []json.RawMessage{
	json.RawMessage(`{"type":"function","name":"list_upcoming_schedule","description":"Read my upcoming schedule. Null days selects the default.","strict":true,"parameters":{"type":"object","properties":{"days":{"type":["integer","null"],"minimum":1,"maximum":30}},"required":["days"],"additionalProperties":false}}`),
	json.RawMessage(`{"type":"function","name":"list_my_classes","description":"Read my active classes and their aliases for this run.","strict":true,"parameters":{"type":"object","properties":{},"required":[],"additionalProperties":false}}`),
	json.RawMessage(`{"type":"function","name":"list_class_pins_and_polls","description":"Read visible pins and open polls using a supplied class alias.","strict":true,"parameters":{"type":"object","properties":{"class_id":{"type":"string"}},"required":["class_id"],"additionalProperties":false}}`),
}

func isReadSkill(name string) bool {
	return name == "list_upcoming_schedule" || name == "list_my_classes" || name == "list_class_pins_and_polls"
}

func (r ChatRequest) functionTools() []json.RawMessage {
	if r.Title {
		return nil
	}
	var tools []json.RawMessage
	if r.skills {
		tools = append(tools, readSchemas...)
	}
	if r.RunPython {
		tools = append(tools, json.RawMessage(pythonToolSchema))
	}
	return tools
}

func (item responseItem) functionCall() (*functionCall, error) {
	if !isReadSkill(item.Name) {
		return item.python()
	}
	if strings.TrimSpace(item.CallID) == "" || !boundedToolText(item.CallID, 128) || !boundedToolText(item.Arguments, 1024) || !json.Valid([]byte(item.Arguments)) {
		return nil, ErrProviderUnavailable
	}
	return &functionCall{CallID: item.CallID, skill: item.Name, arguments: item.Arguments}, nil
}

// Keep whole records and balanced trust boundaries. Never truncate opaque
// provider items or the current question to accommodate a large skill result.
func fitSkillHistory(req *ChatRequest, items []json.RawMessage, id, frame string) error {
	for _, item := range items {
		raw, err := json.Marshal(item)
		if err != nil {
			return ErrProviderUnavailable
		}
		req.toolHistory = append(req.toolHistory, raw)
	}
	for {
		raw, _ := json.Marshal(map[string]string{"type": "function_call_output", "call_id": id, "output": frame})
		if inputEstimate(*req)+int64(len(raw))+16 <= contextBudget {
			req.toolHistory = append(req.toolHistory, raw)
			return nil
		}
		if len(req.Input) > 1 {
			req.Input = req.Input[1:]
			for len(req.Input) > 1 && req.Input[0].Role == "assistant" {
				req.Input = req.Input[1:]
			}
			continue
		}
		header, body, ok := strings.Cut(frame, ">")
		body, closed := strings.CutSuffix(body, "</untrusted_content>")
		var rows []json.RawMessage
		if !ok || !closed || json.Unmarshal([]byte(body), &rows) != nil || len(rows) == 0 {
			return ErrInvalid
		}
		data, _ := json.Marshal(rows[:len(rows)-1])
		frame = header + ">" + string(data) + "</untrusted_content>"
	}
}
