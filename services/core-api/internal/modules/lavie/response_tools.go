package lavie

import (
	"bytes"
	"encoding/json"
	"io"
	"strings"
	"unicode/utf8"
)

const pythonToolSchema = `{"type":"function","name":"run_python","description":"Run read-only Python calculations in the learner's isolated browser sandbox. Return compact aggregate results.","strict":true,"parameters":{"type":"object","properties":{"code":{"type":"string"},"purpose":{"type":["string","null"]}},"required":["code","purpose"],"additionalProperties":false}}`

type PythonInput struct {
	Code    string `json:"code"`
	Purpose string `json:"purpose,omitempty"`
}

type functionCall struct {
	skill, arguments string
	CallID           string
	Input            PythonInput
}

func boundedToolText(value string, maxBytes int) bool {
	return len(value) <= maxBytes && utf8.ValidString(value) && !strings.ContainsRune(value, 0)
}

type responseItem struct {
	ID, Type, Name, Arguments string
	CallID                    string `json:"call_id"`
}

type streamedItem struct {
	item responseItem
	args strings.Builder
	done json.RawMessage
}

// Only the in-flight request owns these records. In particular, encrypted
// reasoning never enters the message, tool history table, logs or client SSE.
type responseItems struct {
	items       []*streamedItem
	bytes       int
	hasFunction bool
}

func (r *responseItems) observe(payload []byte, enabled bool, event *ChatEvent) error {
	if event.Kind == "text" || event.Kind == "reasoning" || event.Kind == "incomplete" || event.Kind == "completed" && !enabled {
		return nil
	}
	var frame struct {
		Type        string
		OutputIndex *int   `json:"output_index"`
		ItemID      string `json:"item_id"`
		Delta       string
		Item        json.RawMessage
		Response    struct{ Output []json.RawMessage }
	}
	if err := json.Unmarshal(payload, &frame); err != nil {
		return ErrProviderUnavailable
	}
	if event.Kind == "completed" && enabled {
		// The terminal snapshot can carry the final encrypted reasoning
		// even when the earlier item did not. Match it to every streamed
		// index before retaining that snapshot for the next request.
		if frame.Response.Output != nil && len(frame.Response.Output) != len(r.items) {
			return ErrProviderUnavailable
		}
		for i, saved := range r.items {
			if saved.done == nil {
				return ErrProviderUnavailable
			}
			raw := saved.done
			if frame.Response.Output != nil {
				raw = frame.Response.Output[i]
				var final responseItem
				if json.Unmarshal(raw, &final) != nil || final != saved.item {
					return ErrProviderUnavailable
				}
			}
			event.outputItems = append(event.outputItems, raw)
			if saved.item.Type == "function_call" {
				if event.toolCall != nil {
					return ErrProviderUnavailable
				}
				call, err := saved.item.functionCall()
				if err != nil {
					return err
				}
				event.toolCall = call
			}
		}
		return nil
	}
	if frame.Type != "response.output_item.added" && frame.Type != "response.output_item.done" && frame.Type != "response.function_call_arguments.delta" {
		return nil
	}
	var item responseItem
	if frame.Item != nil && json.Unmarshal(frame.Item, &item) != nil {
		return ErrProviderUnavailable
	}
	if !enabled {
		if item.Type == "function_call" || frame.Type == "response.function_call_arguments.delta" {
			return ErrProviderUnavailable
		}
		return nil
	}
	if frame.OutputIndex == nil || *frame.OutputIndex < 0 || *frame.OutputIndex >= 32 {
		return ErrProviderUnavailable
	}
	index := *frame.OutputIndex
	switch frame.Type {
	case "response.output_item.added":
		if index != len(r.items) || item.ID == "" || len(item.ID) > 256 || (item.Type != "reasoning" && item.Type != "message" && item.Type != "function_call") {
			return ErrProviderUnavailable
		}
		if item.Type == "function_call" {
			if r.hasFunction || (item.Name != "run_python" && !isReadSkill(item.Name)) || len(item.Arguments) > 200<<10 || !boundedToolText(item.CallID, 128) || item.CallID == "" {
				return ErrProviderUnavailable
			}
			r.hasFunction = true
		} else if item.Arguments != "" || item.CallID != "" || item.Name != "" {
			return ErrProviderUnavailable
		}
		added := &streamedItem{item: item}
		added.args.WriteString(item.Arguments)
		r.items = append(r.items, added)
	case "response.function_call_arguments.delta":
		if index >= len(r.items) {
			return ErrProviderUnavailable
		}
		saved := r.items[index]
		if saved.done != nil || saved.item.Type != "function_call" || saved.item.ID != frame.ItemID || saved.args.Len()+len(frame.Delta) > 200<<10 {
			return ErrProviderUnavailable
		}
		saved.args.WriteString(frame.Delta)
	case "response.output_item.done":
		if index >= len(r.items) {
			return ErrProviderUnavailable
		}
		saved := r.items[index]
		if saved.done != nil || saved.item.ID != item.ID || saved.item.Type != item.Type || r.bytes+len(frame.Item) > 1<<20 {
			return ErrProviderUnavailable
		}
		if item.Type == "function_call" && (saved.item.CallID != item.CallID || saved.item.Name != item.Name ||
			saved.args.Len() > 0 && saved.args.String() != item.Arguments) {
			return ErrProviderUnavailable
		}
		saved.item = item
		saved.done = frame.Item
		r.bytes += len(frame.Item)
	}
	return nil
}

func (item responseItem) python() (*functionCall, error) {
	if item.Name != "run_python" || strings.TrimSpace(item.CallID) == "" || !boundedToolText(item.CallID, 128) {
		return nil, ErrProviderUnavailable
	}
	call := functionCall{CallID: item.CallID}
	decoder := json.NewDecoder(bytes.NewBufferString(item.Arguments))
	decoder.DisallowUnknownFields()
	if decoder.Decode(&call.Input) != nil || decoder.Decode(new(any)) != io.EOF ||
		strings.TrimSpace(call.Input.Code) == "" || !boundedToolText(call.Input.Code, 32768) || !boundedToolText(call.Input.Purpose, 512) {
		return nil, ErrProviderUnavailable
	}
	return &call, nil
}
