package smtpmail

import (
	"bufio"
	"context"
	"encoding/base64"
	"io"
	"mime"
	"net"
	"net/textproto"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"
)

type fakeServer struct {
	addr     string
	mu       sync.Mutex
	commands []string
	data     string
	done     chan struct{}
}

func (f *fakeServer) record(line string) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.commands = append(f.commands, line)
}

func (f *fakeServer) seen(prefix string) bool {
	f.mu.Lock()
	defer f.mu.Unlock()
	for _, c := range f.commands {
		if strings.HasPrefix(strings.ToUpper(c), prefix) {
			return true
		}
	}
	return false
}

// startFakeServer speaks minimal SMTP without TLS. If silent, it accepts and never answers.
func startFakeServer(t *testing.T, silent bool) *fakeServer {
	t.Helper()
	l, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	f := &fakeServer{addr: l.Addr().String(), done: make(chan struct{})}
	t.Cleanup(func() { _ = l.Close() })
	go func() {
		conn, err := l.Accept()
		if err != nil {
			return
		}
		defer conn.Close()
		defer close(f.done)
		if silent {
			_, _ = io.Copy(io.Discard, conn)
			return
		}
		r := textproto.NewReader(bufio.NewReader(conn))
		w := func(s string) { _, _ = conn.Write([]byte(s + "\r\n")) }
		w("220 fake ESMTP")
		for {
			line, err := r.ReadLine()
			if err != nil {
				return
			}
			f.record(line)
			switch cmd := strings.ToUpper(line); {
			case strings.HasPrefix(cmd, "EHLO"):
				w("250-fake")
				w("250 8BITMIME")
			case strings.HasPrefix(cmd, "MAIL FROM"), strings.HasPrefix(cmd, "RCPT TO"):
				w("250 OK")
			case cmd == "DATA":
				w("354 go ahead")
				body, err := r.ReadDotLines()
				if err != nil {
					return
				}
				f.mu.Lock()
				f.data = strings.Join(body, "\r\n")
				f.mu.Unlock()
				w("250 queued")
			case cmd == "QUIT":
				w("221 bye")
				return
			default:
				w("502 unsupported")
			}
		}
	}()
	return f
}

func configFor(t *testing.T, addr string, requireTLS bool) Config {
	t.Helper()
	host, port, _ := net.SplitHostPort(addr)
	p, _ := strconv.Atoi(port)
	return Config{Host: host, Port: p, From: "no-reply@badmintonhub.local", RequireTLS: requireTLS, Timeout: 5 * time.Second}
}

func TestSendDeliversUTF8Message(t *testing.T) {
	server := startFakeServer(t, false)
	sender, err := New(configFor(t, server.addr, false))
	if err != nil {
		t.Fatal(err)
	}
	subject := "Xác minh email cho Badminton Hub"
	body := "Chào bạn,\n\nNhấn vào liên kết để xác minh email."
	if err := sender.Send(context.Background(), Message{To: "nguoi@example.com", Subject: subject, TextBody: body, MessageID: "key-123"}); err != nil {
		t.Fatalf("send: %v", err)
	}
	<-server.done
	if !server.seen("MAIL FROM:<NO-REPLY@BADMINTONHUB.LOCAL>") || !server.seen("RCPT TO:<NGUOI@EXAMPLE.COM>") {
		t.Fatalf("unexpected envelope: %v", server.commands)
	}
	header, rest, _ := strings.Cut(server.data, "\r\n\r\n")
	headers := map[string]string{}
	for _, line := range strings.Split(header, "\r\n") {
		name, value, ok := strings.Cut(line, ":")
		if ok {
			headers[strings.ToLower(name)] = strings.TrimSpace(value)
		}
	}
	decoded, err := new(mime.WordDecoder).DecodeHeader(headers["subject"])
	if err != nil || decoded != subject {
		t.Fatalf("subject = %q (%v), want %q", decoded, err, subject)
	}
	if headers["content-type"] != "text/plain; charset=UTF-8" {
		t.Fatalf("content-type = %q", headers["content-type"])
	}
	if !strings.Contains(headers["message-id"], "key-123") {
		t.Fatalf("message-id = %q", headers["message-id"])
	}
	raw, err := base64.StdEncoding.DecodeString(strings.ReplaceAll(rest, "\r\n", ""))
	if err != nil || string(raw) != strings.ReplaceAll(body, "\n", "\r\n") && string(raw) != body {
		t.Fatalf("body = %q (%v)", raw, err)
	}
}

func TestSendHonoursContextDeadline(t *testing.T) {
	server := startFakeServer(t, true)
	sender, err := New(configFor(t, server.addr, false))
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 200*time.Millisecond)
	defer cancel()
	started := time.Now()
	err = sender.Send(ctx, Message{To: "a@example.com", Subject: "s", TextBody: "b", MessageID: "k"})
	if err == nil {
		t.Fatal("expected an error from a hung server")
	}
	if elapsed := time.Since(started); elapsed > time.Second {
		t.Fatalf("send blocked for %s", elapsed)
	}
}

func TestRequireTLSRefusesPlainServer(t *testing.T) {
	server := startFakeServer(t, false)
	cfg := configFor(t, server.addr, true)
	cfg.Username, cfg.Password = "user", "secret"
	sender, err := New(cfg)
	if err != nil {
		t.Fatal(err)
	}
	if err := sender.Send(context.Background(), Message{To: "a@example.com", Subject: "s", TextBody: "b", MessageID: "k"}); err == nil {
		t.Fatal("expected an error when STARTTLS is unavailable")
	}
	<-server.done
	if server.seen("AUTH") || server.seen("MAIL FROM") {
		t.Fatalf("server received commands over plaintext: %v", server.commands)
	}
}
