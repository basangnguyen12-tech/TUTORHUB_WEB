package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"sync"
	"time"
)

// sseWriter owns all writes, including heartbeat comments. Close waits for the
// heartbeat goroutine before the HTTP handler returns its ResponseWriter.
type sseWriter struct {
	w          http.ResponseWriter
	controller *http.ResponseController
	stop       context.CancelFunc
	done       chan struct{}
	mu         sync.Mutex
	opened     bool
	failure    error
}

func newSSEWriter(ctx context.Context, w http.ResponseWriter, heartbeat time.Duration, onError context.CancelFunc) *sseWriter {
	ctx, stop := context.WithCancel(ctx)
	s := &sseWriter{w: w, controller: http.NewResponseController(w), stop: stop, done: make(chan struct{})}
	go func() {
		defer close(s.done)
		t := time.NewTicker(heartbeat)
		defer t.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-t.C:
				s.mu.Lock()
				switch {
				case s.failure != nil:
				case s.opened:
					s.failure = s.write([]byte(": ka\n\n"))
				default:
					// Connecting to the provider can outlive the server's first
					// deadline. Keep the option to send Problem Details until
					// the run is ready, without committing an SSE response.
					s.failure = s.controller.SetWriteDeadline(time.Now().Add(30 * time.Second))
				}
				failed := s.failure != nil
				s.mu.Unlock()
				if failed {
					onError()
					return
				}
			}
		}
	}()
	return s
}
func (s *sseWriter) Close() { s.stop(); <-s.done }
func (s *sseWriter) write(frame []byte) error {
	if err := s.controller.SetWriteDeadline(time.Now().Add(30 * time.Second)); err != nil {
		return err
	}
	s.opened = true
	if _, err := s.w.Write(frame); err != nil {
		return err
	}
	return s.controller.Flush()
}
func (s *sseWriter) Event(event string, data any) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.failure != nil {
		return s.failure
	}
	payload, err := json.Marshal(data)
	if err != nil {
		return err
	}
	if !s.opened {
		s.w.Header().Set("Content-Type", "text/event-stream; charset=utf-8")
		s.w.Header().Set("Cache-Control", "no-store, no-transform")
		s.w.Header().Set("X-Accel-Buffering", "no")
	}
	var frame bytes.Buffer
	fmt.Fprintf(&frame, "event: %s\ndata: ", event)
	frame.Write(payload)
	frame.WriteString("\n\n")
	s.failure = s.write(frame.Bytes())
	return s.failure
}
