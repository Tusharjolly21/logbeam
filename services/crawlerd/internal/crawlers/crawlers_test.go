package crawlers

import "testing"

func TestClassify(t *testing.T) {
	tests := []struct {
		name     string
		ua       string
		wantOK   bool
		provider string
		crawler  string
		purpose  Purpose
	}{
		{"openai training", "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.2; +https://openai.com/gptbot", true, "OpenAI", "GPTBot", Training},
		{"openai search", "Mozilla/5.0 (compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot)", true, "OpenAI", "OAI-SearchBot", Indexing},
		{"chatgpt user fetch", "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot", true, "OpenAI", "ChatGPT-User", Fetch},
		{"anthropic training", "Mozilla/5.0 (compatible; ClaudeBot/1.0; +claudebot@anthropic.com)", true, "Anthropic", "ClaudeBot", Training},
		{"anthropic search", "Claude-SearchBot", true, "Anthropic", "Claude-SearchBot", Indexing},
		{"anthropic user", "Mozilla/5.0 (compatible; Claude-User/1.0)", true, "Anthropic", "Claude-User", Fetch},
		{"case insensitive", "mozilla/5.0 (compatible; perplexitybot/1.0)", true, "Perplexity", "PerplexityBot", Indexing},
		{"perplexity user", "Mozilla/5.0 (compatible; Perplexity-User/1.0)", true, "Perplexity", "Perplexity-User", Fetch},
		{"meta agent", "meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)", true, "Meta", "Meta-ExternalAgent", General},
		{"meta fetcher", "meta-externalfetcher/1.1", true, "Meta", "Meta-ExternalFetcher", Fetch},
		{"facebookbot", "Mozilla/5.0 (compatible; FacebookBot/1.0)", true, "Meta", "FacebookBot", General},
		{"amazonbot", "Mozilla/5.0 (Macintosh) AppleWebKit/600.2.5 (Applebot/0.1) Amazonbot/0.1", true, "Amazon", "Amazonbot", General},
		{"applebot", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_5) Version/13.1.1 Safari/605.1.15 (Applebot/0.1; +http://www.apple.com/go/applebot)", true, "Apple", "Applebot", General},
		{"bytespider", "Mozilla/5.0 (Linux; Android 5.0) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36 (compatible; Bytespider; spider-feedback@bytedance.com)", true, "ByteDance", "Bytespider", General},
		{"common crawl", "CCBot/2.0 (https://commoncrawl.org/faq/)", true, "Common Crawl", "CCBot", General},
		{"duckassist", "DuckAssistBot/1.2; (+http://duckduckgo.com/duckassistbot.html)", true, "DuckDuckGo", "DuckAssistBot", Fetch},
		{"human chrome", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36", false, "", "", ""},
		{"googlebot is not an AI crawler", "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", false, "", "", ""},
		{"empty", "", false, "", "", ""},
		{"a name inside another word does not match", "SomeCCBotanical/1.0", false, "", "", ""},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got, ok := Classify(tc.ua)
			if ok != tc.wantOK {
				t.Fatalf("Classify(%q) ok = %v, want %v (got %+v)", tc.ua, ok, tc.wantOK, got)
			}
			if !ok {
				return
			}
			if got.Provider != tc.provider || got.Name != tc.crawler || got.Purpose != tc.purpose {
				t.Fatalf("Classify(%q) = %+v, want %s/%s/%s", tc.ua, got, tc.provider, tc.crawler, tc.purpose)
			}
		})
	}
}

func TestCatalogIsConsistent(t *testing.T) {
	seen := map[string]bool{}
	for _, c := range Catalog() {
		if c.Name == "" || c.Provider == "" || c.Token == "" {
			t.Errorf("incomplete entry %+v", c)
		}
		if !c.Purpose.Valid() {
			t.Errorf("%s has invalid purpose %q", c.Name, c.Purpose)
		}
		if seen[c.Name] {
			t.Errorf("duplicate crawler %s", c.Name)
		}
		seen[c.Name] = true
	}
	if len(seen) < 20 {
		t.Errorf("expected at least 20 crawlers, got %d", len(seen))
	}
}

// A longer, more specific token must win over a shorter one it contains.
func TestMoreSpecificTokenWins(t *testing.T) {
	got, ok := Classify("Mozilla/5.0 (compatible; Meta-ExternalFetcher/1.1)")
	if !ok || got.Name != "Meta-ExternalFetcher" {
		t.Fatalf("got %+v ok=%v", got, ok)
	}
}
