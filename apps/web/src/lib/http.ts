import "server-only";
import { z, ZodError } from "zod";

export class HttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

const buckets = new Map<string, { count: number; resetAt: number }>();

// shortcut: per-process memory, move to a shared store when more than one web process runs.
export function rateLimit(request: Request, name: string, limit: number, windowSeconds = 60): void {
  const ip = request.headers.get("x-real-ip") ?? "local";
  const key = `${name}:${ip}`;
  const now = Date.now();
  if (buckets.size > 20_000) for (const [k, b] of buckets) if (b.resetAt < now) buckets.delete(k);
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt < now) return void buckets.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
  if (++bucket.count > limit) throw new HttpError(429, "Too many requests. Try again in a minute.");
}

export const plain = (value: unknown): unknown => JSON.parse(JSON.stringify(value, (_key, v: unknown) => (typeof v === "bigint" ? v.toString() : v)));

export function json(value: unknown, init?: ResponseInit): Response {
  return Response.json(plain(value), init);
}

export const MAX_BODY = 512 * 1024;

export async function readBody<T extends z.ZodType>(request: Request, schema: T): Promise<z.output<T>> {
  const text = await request.text();
  if (text.length > MAX_BODY) throw new HttpError(413, "The request body is too large.");
  try {
    return schema.parse(JSON.parse(text));
  } catch (error) {
    if (error instanceof ZodError) throw error;
    throw new HttpError(400, "The request body is not valid JSON.");
  }
}

type Handler<C> = (request: Request, context: C) => Promise<Response>;

export function route<C>(handler: Handler<C>, { open = false }: { open?: boolean } = {}): Handler<C> {
  return async (request, context) => {
    let response: Response;
    try {
      response = await handler(request, context);
    } catch (error) {
      if (error instanceof HttpError) response = json({ error: error.message }, { status: error.status });
      else if (error instanceof ZodError) response = json({ error: error.issues[0]?.message ?? "Invalid input", field: error.issues[0]?.path.join(".") }, { status: 400 });
      else {
        console.error(JSON.stringify({ scope: "api", path: new URL(request.url).pathname, error: (error as Error).message }));
        response = json({ error: "The request could not be completed." }, { status: 500 });
      }
    }
    if (open) response.headers.set("access-control-allow-origin", "*");
    return response;
  };
}
