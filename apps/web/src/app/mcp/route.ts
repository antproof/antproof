import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { HttpError, MAX_BODY, rateLimit, route } from "@/lib/http";
import { createMcpServer } from "@/lib/mcp";

const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type, accept, mcp-protocol-version, mcp-session-id", "access-control-allow-methods": "GET, POST, DELETE" };

// Stateless: each request gets its own server, so any client can connect without a session.
export const POST = route(async (request) => {
  rateLimit(request, "mcp", 60);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) throw new HttpError(413, "The request body is too large.");
  const server = createMcpServer(request);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  return transport.handleRequest(request);
}, { open: true });

export const GET = async () => new Response(null, { status: 405, headers: { allow: "POST", ...cors } });
export const DELETE = GET;
export const OPTIONS = async () => new Response(null, { status: 204, headers: cors });
