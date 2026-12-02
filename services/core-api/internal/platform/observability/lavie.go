package observability

import (
	"bytes"
	"fmt"
	"io"
	"slices"
	"sync"
	"time"
)

type lavieMetrics struct {
	mu                   sync.Mutex
	runs                 map[[3]string]int64
	tokens               map[[2]string]int64
	costs                map[string]int64
	errors               map[[2]string]int64
	ttftCount, ttftNanos int64
	buckets              [6]int64
}

var lavieBuckets = [...]time.Duration{250 * time.Millisecond, 500 * time.Millisecond, time.Second, 1200 * time.Millisecond, 2500 * time.Millisecond, 5 * time.Second}

func validAlias(s string) bool { return s == "fast" || s == "standard" || s == "deep" }

func (m *Metrics) LavieRun(outcome, mode, alias string, ttft time.Duration) {
	if !validAlias(alias) || !slices.Contains([]string{"complete", "interrupted", "failed", "blocked"}, outcome) || !slices.Contains([]string{"tutor", "solve", "deep"}, mode) {
		return
	}
	l := &m.lavie
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.runs == nil {
		l.runs = make(map[[3]string]int64)
	}
	l.runs[[3]string{outcome, mode, alias}]++
	if ttft > 0 {
		l.ttftCount++
		l.ttftNanos += int64(ttft)
		for i, b := range lavieBuckets {
			if ttft <= b {
				l.buckets[i]++
			}
		}
	}
}
func (m *Metrics) LavieUsage(alias string, input, cached, output, reasoning, cost int64) {
	if !validAlias(alias) || min(input, cached, output, reasoning, cost) < 0 {
		return
	}
	l := &m.lavie
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.tokens == nil {
		l.tokens = make(map[[2]string]int64)
		l.costs = make(map[string]int64)
	}
	for kind, n := range map[string]int64{"input": input, "cached_input": cached, "output": output, "reasoning": reasoning} {
		l.tokens[[2]string{kind, alias}] += n
	}
	l.costs[alias] += cost
}
func (m *Metrics) LavieProviderError(provider, code string) {
	if (provider != "fake" && provider != "openai") || (code != "lavie_provider_error" && code != "lavie_unavailable") {
		return
	}
	l := &m.lavie
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.errors == nil {
		l.errors = make(map[[2]string]int64)
	}
	l.errors[[2]string{provider, code}]++
}
func (m *Metrics) writeLavie(destination io.Writer) {
	var buffer bytes.Buffer
	w := &buffer
	l := &m.lavie
	l.mu.Lock()
	fmt.Fprintln(w, "# TYPE lavie_runs_total counter")
	for labels, n := range l.runs {
		fmt.Fprintf(w, "lavie_runs_total{outcome=%q,mode=%q,model_alias=%q} %d\n", labels[0], labels[1], labels[2], n)
	}
	fmt.Fprintln(w, "# TYPE lavie_tokens_total counter")
	for labels, n := range l.tokens {
		fmt.Fprintf(w, "lavie_tokens_total{kind=%q,model_alias=%q} %d\n", labels[0], labels[1], n)
	}
	fmt.Fprintln(w, "# TYPE lavie_cost_micros_total counter")
	for alias, n := range l.costs {
		fmt.Fprintf(w, "lavie_cost_micros_total{model_alias=%q} %d\n", alias, n)
	}
	fmt.Fprintln(w, "# TYPE lavie_provider_errors_total counter")
	for labels, n := range l.errors {
		fmt.Fprintf(w, "lavie_provider_errors_total{provider=%q,code=%q} %d\n", labels[0], labels[1], n)
	}
	fmt.Fprintln(w, "# TYPE lavie_ttft_seconds histogram")
	for i, b := range lavieBuckets {
		fmt.Fprintf(w, "lavie_ttft_seconds_bucket{le=\"%g\"} %d\n", b.Seconds(), l.buckets[i])
	}
	fmt.Fprintf(w, "lavie_ttft_seconds_bucket{le=\"+Inf\"} %d\nlavie_ttft_seconds_count %d\nlavie_ttft_seconds_sum %g\n", l.ttftCount, l.ttftCount, time.Duration(l.ttftNanos).Seconds())
	l.mu.Unlock()
	_, _ = buffer.WriteTo(destination)
}
