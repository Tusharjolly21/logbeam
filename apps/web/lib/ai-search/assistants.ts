import type { BrandId } from "../icons/brands";
import { AI_HOSTS } from "../stats/ai-sources";

/** An AI assistant people chat with, the company behind it (as services/crawlerd names it) and its logo. */
export interface Assistant {
  id: string;
  name: string;
  /** Company name, matching the crawler provider names (OpenAI, Anthropic...), so referrals and crawls join up. */
  provider: string;
  /** Referrer hosts (and their subdomains) its links arrive from. */
  hosts: readonly string[];
  /** Bundled logo, when there is one; others show a line icon, never a letter. */
  brand: BrandId | null;
}

/** Every host in AI_HOSTS belongs to exactly one assistant here (tested). */
export const ASSISTANTS: readonly Assistant[] = [
  { id: "chatgpt", name: "ChatGPT", provider: "OpenAI", hosts: ["chatgpt.com", "chat.openai.com"], brand: "chatgpt" },
  { id: "claude", name: "Claude", provider: "Anthropic", hosts: ["claude.ai"], brand: "claude" },
  { id: "perplexity", name: "Perplexity", provider: "Perplexity", hosts: ["perplexity.ai"], brand: "perplexity" },
  { id: "gemini", name: "Gemini", provider: "Google", hosts: ["gemini.google.com"], brand: "gemini" },
  { id: "copilot", name: "Copilot", provider: "Microsoft", hosts: ["copilot.microsoft.com"], brand: "copilot" },
  { id: "meta-ai", name: "Meta AI", provider: "Meta", hosts: ["meta.ai"], brand: "metaai" },
  { id: "grok", name: "Grok", provider: "xAI", hosts: ["grok.com"], brand: "grok" },
  { id: "deepseek", name: "DeepSeek", provider: "DeepSeek", hosts: ["deepseek.com"], brand: "deepseek" },
  { id: "mistral", name: "Le Chat", provider: "Mistral", hosts: ["chat.mistral.ai"], brand: "mistral" },
  { id: "you", name: "You.com", provider: "You.com", hosts: ["you.com"], brand: null },
  { id: "phind", name: "Phind", provider: "Phind", hosts: ["phind.com"], brand: "phind" },
  { id: "poe", name: "Poe", provider: "Quora", hosts: ["poe.com"], brand: "poe" },
  { id: "kimi", name: "Kimi", provider: "Moonshot AI", hosts: ["kimi.com"], brand: "kimi" },
];

const matches = (host: string, h: string) => host === h || host.endsWith(`.${h}`);

/** The assistant a referrer host belongs to, or null for a host that is not an AI assistant's. */
export function assistantForHost(host: string): Assistant | null {
  const h = host.toLowerCase();
  return ASSISTANTS.find((a) => a.hosts.some((x) => matches(h, x))) ?? null;
}

/** For the test: hosts the referral query counts that no assistant claims. */
export const unclaimedHosts = () => AI_HOSTS.filter((h) => !assistantForHost(h));
