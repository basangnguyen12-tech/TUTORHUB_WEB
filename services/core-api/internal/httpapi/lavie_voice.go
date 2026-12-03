package httpapi

import (
	"errors"
	"io"
	"mime"
	"net/http"
	"strconv"

	"github.com/tutorhub-v2/core-api/internal/modules/lavie"
)

func (h lavieHandlers) voice(next lavieEndpoint) lavieEndpoint {
	return func(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
		if e := h.service.VoiceAccess(r.Context(), a); e != nil {
			return e
		}
		return next(w, r, a)
	}
}

type voiceRecording struct {
	data       []byte
	durationMS *int
	locale     string
}

func readRecording(w http.ResponseWriter, r *http.Request) (rec voiceRecording, err error) {
	const maxBody = 10 << 20
	if r.ContentLength > maxBody {
		return rec, lavie.ErrAudioTooLarge
	}
	media, _, e := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if e != nil || media != "multipart/form-data" {
		return rec, lavie.ErrInvalidAudioFormat
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxBody)
	reader, e := r.MultipartReader()
	if e != nil {
		return rec, lavie.ErrInvalidAudioFormat
	}
	defer func() {
		var size *http.MaxBytesError
		if errors.As(err, &size) {
			err = lavie.ErrAudioTooLarge
		}
	}()
	seen := map[string]bool{}
	for {
		p, e := reader.NextRawPart()
		if errors.Is(e, io.EOF) {
			break
		}
		if e != nil {
			var size *http.MaxBytesError
			if errors.As(e, &size) {
				return rec, lavie.ErrAudioTooLarge
			}
			return rec, lavie.ErrInvalidAudioFormat
		}
		name := p.FormName()
		if seen[name] || p.Header.Get("Content-Transfer-Encoding") != "" {
			return rec, lavie.ErrInvalid
		}
		seen[name] = true
		if name == "file" {
			rec.data, e = io.ReadAll(p)
			if e != nil {
				return rec, e
			}
			if len(rec.data) == 0 {
				return rec, lavie.ErrInvalidAudioFormat
			}
			continue
		}
		if (name != "duration_ms" && name != "locale") || p.FileName() != "" {
			return rec, lavie.ErrInvalid
		}
		b, e := io.ReadAll(io.LimitReader(p, 32))
		if e != nil {
			return rec, e
		}
		if len(b) == 32 {
			return rec, lavie.ErrInvalid
		}
		if name == "duration_ms" {
			n, e := strconv.Atoi(string(b))
			if e != nil || n <= 0 {
				return rec, lavie.ErrInvalid
			}
			if n > 120000 {
				return rec, lavie.ErrAudioTooLong
			}
			rec.durationMS = &n
		} else {
			rec.locale = string(b)
			if rec.locale != "vi" && rec.locale != "en" {
				return rec, lavie.ErrInvalid
			}
		}
	}
	if _, err = io.Copy(io.Discard, r.Body); err != nil {
		return rec, err
	}
	if !seen["file"] {
		return rec, lavie.ErrInvalidAudioFormat
	}
	return rec, nil
}
func (h lavieHandlers) transcribe(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	rec, e := readRecording(w, r)
	if e != nil {
		return e
	}
	out, e := h.service.TranscribeAudio(r.Context(), a, rec.data, rec.durationMS, rec.locale)
	if e == nil {
		writeJSON(h.auth.logger, w, 200, out)
	}
	return e
}
func (h lavieHandlers) speechAudio(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	var in lavie.ReadSpeechInput
	if e := decodeJSONBody(w, r, &in, 6*4096+1024, validateUTF8Object); e != nil {
		return lavie.ErrInvalid
	}
	out, e := h.service.SynthesizeSpeech(r.Context(), a, in)
	if e != nil {
		return e
	}
	w.Header().Set("Content-Type", out.MediaType)
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.WriteHeader(200)
	_, _ = w.Write(out.Data)
	return nil
}
func (h lavieHandlers) startVoice(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	var in lavie.StartVoiceInput
	if e := decodeJSONBody(w, r, &in, 6*65536+2048, validateUTF8Object); e != nil {
		return lavie.ErrInvalid
	}
	out, e := h.service.CreateVoice(r.Context(), a, in)
	if e == nil {
		w.Header().Set("Cache-Control", "no-store")
		writeJSON(h.auth.logger, w, 201, out)
	}
	return e
}
func (h lavieHandlers) completeVoice(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	id, e := lavieID(r, "session_id")
	if e != nil {
		return e
	}
	var in lavie.CompleteVoiceInput
	if e := decodeJSONBody(w, r, &in, 6*40*16000+8192, validateUTF8Object); e != nil {
		return lavie.ErrInvalid
	}
	out, e := h.service.CompleteVoice(r.Context(), a, id, in)
	if e == nil {
		writeJSON(h.auth.logger, w, 200, out)
	}
	return e
}
