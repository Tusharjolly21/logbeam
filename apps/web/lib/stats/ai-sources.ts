/**
 * Referrer hosts of AI assistants, for the "AI referrals" tab. A referrer matches when it is
 * one of these hosts or a subdomain of one. The list is a constant: it is bound as a query
 * parameter, never built from user input.
 */
export const AI_HOSTS = [
  "chatgpt.com",
  "chat.openai.com",
  "perplexity.ai",
  "claude.ai",
  "gemini.google.com",
  "copilot.microsoft.com",
  "you.com",
  "phind.com",
  "deepseek.com",
  "grok.com",
  "poe.com",
  "meta.ai",
  "chat.mistral.ai",
  "kimi.com",
] as const;

export function isAiHost(host: string, hosts: readonly string[] = AI_HOSTS): boolean {
  return hosts.some((h) => host === h || host.endsWith(`.${h}`));
}
