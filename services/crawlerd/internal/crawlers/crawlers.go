// Package crawlers recognises AI crawlers from their User-Agent header.
//
// The catalog is data, not code: add a row to catalog and the tests, nothing else changes.
// Only crawlers that announce themselves are matched. Anything else, including ordinary
// search engines and humans, is not an AI crawler as far as LogBeam is concerned.
package crawlers

import (
	"sort"
	"strings"
)

// Purpose says why a crawler fetches pages, which decides how a site owner reads the traffic.
type Purpose string

const (
	// Fetch is a request made on behalf of a person using an AI assistant right now.
	Fetch Purpose = "fetch"
	// Indexing builds a search index that an AI product answers from.
	Indexing Purpose = "indexing"
	// Training collects pages to train models.
	Training Purpose = "training"
	// General is broad crawling with no single declared AI purpose.
	General Purpose = "general"
)

// Valid reports whether p is one of the known purposes.
func (p Purpose) Valid() bool {
	switch p {
	case Fetch, Indexing, Training, General:
		return true
	}
	return false
}

// Crawler is one known AI crawler.
type Crawler struct {
	// Name is the product token the operator publishes, in its published capitalisation.
	Name     string
	Provider string
	Purpose  Purpose
	// Token is what appears in the User-Agent, lower case. It is matched on word boundaries.
	Token string
}

func c(provider, name string, purpose Purpose) Crawler {
	return Crawler{Name: name, Provider: provider, Purpose: purpose, Token: strings.ToLower(name)}
}

var catalog = []Crawler{
	c("OpenAI", "GPTBot", Training),
	c("OpenAI", "OAI-SearchBot", Indexing),
	c("OpenAI", "ChatGPT-User", Fetch),
	c("Anthropic", "ClaudeBot", Training),
	c("Anthropic", "Claude-SearchBot", Indexing),
	c("Anthropic", "Claude-User", Fetch),
	c("Perplexity", "PerplexityBot", Indexing),
	c("Perplexity", "Perplexity-User", Fetch),
	c("Meta", "Meta-ExternalAgent", General),
	c("Meta", "Meta-ExternalFetcher", Fetch),
	c("Meta", "FacebookBot", General),
	c("Amazon", "Amazonbot", General),
	c("Apple", "Applebot", General),
	c("ByteDance", "Bytespider", General),
	c("Common Crawl", "CCBot", General),
	c("DuckDuckGo", "DuckAssistBot", Fetch),
	c("Mistral", "MistralAI-User", Fetch),
	c("Google", "Google-CloudVertexBot", General),
	c("Ai2", "AI2Bot", Training),
	c("Diffbot", "Diffbot", General),
	c("You.com", "YouBot", Indexing),
	c("Cohere", "cohere-ai", General),
}

// byLength holds the catalog longest token first, so that a more specific crawler
// ("meta-externalfetcher") is tried before a shorter token it might contain.
var byLength = func() []Crawler {
	out := append([]Crawler(nil), catalog...)
	sort.SliceStable(out, func(i, j int) bool { return len(out[i].Token) > len(out[j].Token) })
	return out
}()

// Catalog returns a copy of every known crawler.
func Catalog() []Crawler { return append([]Crawler(nil), catalog...) }

// Classify returns the crawler a User-Agent belongs to, if it is a known AI crawler.
func Classify(userAgent string) (Crawler, bool) {
	ua := strings.ToLower(userAgent)
	if ua == "" {
		return Crawler{}, false
	}
	for _, cr := range byLength {
		if containsToken(ua, cr.Token) {
			return cr, true
		}
	}
	return Crawler{}, false
}

// containsToken finds token in s where it is not glued to other letters or digits, so
// "ccbot" matches "CCBot/2.0" but not "SomeCCBotanical".
func containsToken(s, token string) bool {
	for from := 0; ; {
		i := strings.Index(s[from:], token)
		if i < 0 {
			return false
		}
		start := from + i
		end := start + len(token)
		if (start == 0 || !isWordByte(s[start-1])) && (end == len(s) || !isWordByte(s[end])) {
			return true
		}
		from = start + 1
	}
}

func isWordByte(b byte) bool {
	return b >= 'a' && b <= 'z' || b >= '0' && b <= '9'
}
