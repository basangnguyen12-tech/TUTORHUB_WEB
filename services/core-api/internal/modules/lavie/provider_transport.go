package lavie

import (
	"context"
	"crypto/tls"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"regexp"
	"strings"
	"time"

	"github.com/tutorhub-v2/core-api/internal/config"
)

func validateBase(raw string, custom bool) (base string, official bool, err error) {
	if strings.TrimRight(raw, "/") == config.LavieOfficialURL {
		return config.LavieOfficialURL, true, nil
	}
	u, err := url.Parse(raw)
	if err != nil || !custom || u.Scheme != "https" || u.Opaque != "" || u.User != nil ||
		u.Hostname() == "" || u.RawQuery != "" || u.ForceQuery || strings.Contains(raw, "#") ||
		strings.ContainsAny(u.Path, "\\\r\n") {
		return "", false, ErrProviderUnavailable
	}
	host := strings.ToLower(strings.TrimSuffix(u.Hostname(), "."))
	if host == "api.openai.com" {
		return "", false, ErrProviderUnavailable
	}
	if ip, err := netip.ParseAddr(host); err == nil {
		if !publicIP(ip) {
			return "", false, ErrProviderUnavailable
		}
	} else if len(host) > 253 || !publicDNSName.MatchString(host) || strings.HasSuffix(host, ".localhost") ||
		strings.HasSuffix(host, ".local") || strings.HasSuffix(host, ".internal") {
		return "", false, ErrProviderUnavailable
	}
	return strings.TrimRight(raw, "/"), false, nil
}

var publicDNSName = regexp.MustCompile(`^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$`)

var nonPublicRanges = []netip.Prefix{
	netip.MustParsePrefix("0.0.0.0/8"), netip.MustParsePrefix("100.64.0.0/10"),
	netip.MustParsePrefix("192.0.0.0/24"), netip.MustParsePrefix("192.0.2.0/24"),
	netip.MustParsePrefix("192.88.99.0/24"), netip.MustParsePrefix("198.18.0.0/15"),
	netip.MustParsePrefix("198.51.100.0/24"), netip.MustParsePrefix("203.0.113.0/24"),
	netip.MustParsePrefix("240.0.0.0/4"), netip.MustParsePrefix("2001::/23"),
	netip.MustParsePrefix("2001:db8::/32"), netip.MustParsePrefix("2002::/16"),
}
var globalIPv6 = netip.MustParsePrefix("2000::/3")

func publicIP(ip netip.Addr) bool {
	ip = ip.Unmap()
	if !ip.IsGlobalUnicast() || ip.IsPrivate() || ip.Zone() != "" || (ip.Is6() && !globalIPv6.Contains(ip)) {
		return false
	}
	for _, rng := range nonPublicRanges {
		if rng.Contains(ip) {
			return false
		}
	}
	return true
}

func publicClient() *http.Client {
	d := &net.Dialer{Timeout: 5 * time.Second, KeepAlive: 30 * time.Second}
	t := &http.Transport{
		TLSClientConfig:     &tls.Config{MinVersion: tls.VersionTLS12},
		TLSHandshakeTimeout: 8 * time.Second, ResponseHeaderTimeout: 25 * time.Second,
		IdleConnTimeout: 60 * time.Second, MaxResponseHeaderBytes: 32 << 10,
		DialContext: func(ctx context.Context, network, address string) (net.Conn, error) {
			host, port, err := net.SplitHostPort(address)
			if err != nil {
				return nil, ErrProviderUnavailable
			}
			ips, err := net.DefaultResolver.LookupNetIP(ctx, "ip", host)
			if err != nil || len(ips) == 0 {
				return nil, ErrProviderUnavailable
			}
			for _, ip := range ips {
				if !publicIP(ip) {
					return nil, ErrProviderUnavailable
				}
			}
			// Dial an already-validated address while Transport retains the
			// original hostname for TLS SNI and certificate validation.
			for _, ip := range ips {
				conn, err := d.DialContext(ctx, network, net.JoinHostPort(ip.String(), port))
				if err == nil {
					return conn, nil
				}
			}
			return nil, ErrProviderUnavailable
		},
	}
	return &http.Client{Transport: t, CheckRedirect: func(_ *http.Request, _ []*http.Request) error { return http.ErrUseLastResponse }}
}
