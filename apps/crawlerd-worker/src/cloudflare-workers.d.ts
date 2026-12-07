// The part of the Workers runtime module this package uses. Wrangler provides the real one at build time.
declare module "cloudflare:workers" {
  export abstract class DurableObject<Env = unknown> {
    protected readonly ctx: unknown;
    protected readonly env: Env;
    constructor(ctx: unknown, env: Env);
    fetch(request: Request): Promise<Response>;
  }
}
