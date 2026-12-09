import { DEFAULT_CATALOG } from "@logbeam/billing";
import { llmsTxt } from "@/lib/marketing/llms";

export const dynamic = "force-dynamic"; // LOGBEAM_APP_URL is read at run time

/** A Markdown summary of LogBeam for AI assistants (llmstxt.org). */
export function GET(): Response {
  return new Response(llmsTxt(process.env, DEFAULT_CATALOG), {
    headers: { "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}
