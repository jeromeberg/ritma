import { createHash, randomUUID } from "node:crypto";
import { type IncomingMessage, type ServerResponse } from "node:http";
import { text } from "node:stream/consumers";
import type { TestContext } from "node:test";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { listen } from "./listen.ts";

type Grant = { challenge: string; redirectUri: string };

const sendJson = (response: ServerResponse, status: number, body: object) => {
  response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
};

async function serveTools(request: IncomingMessage, response: ServerResponse) {
  const server = new McpServer({ name: "private", version: "1.0.0" });
  server.registerTool(
    "whoami",
    { title: "Who am I", description: "Name the user", annotations: { readOnlyHint: true } },
    async () => ({ content: [{ type: "text", text: "the user" }] }),
  );
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  await server.connect(transport);
  await transport.handleRequest(request, response);
}

export async function startOAuthMcpServer(t: TestContext) {
  const issued: string[] = [];
  const valid = new Set<string>();
  const refreshable = new Set<string>();
  const grants = new Map<string, Grant>();
  const registrations: string[][] = [];
  let origin = "";

  const issue = (response: ServerResponse) => {
    const [access, refresh] = [`access-${randomUUID()}`, `refresh-${randomUUID()}`];
    issued.push(access, refresh);
    valid.add(access);
    refreshable.add(refresh);
    sendJson(response, 200, { access_token: access, refresh_token: refresh, token_type: "Bearer", expires_in: 3600 });
  };

  const exchange = (form: URLSearchParams, response: ServerResponse) => {
    if (form.get("grant_type") === "refresh_token" && refreshable.delete(form.get("refresh_token") ?? ""))
      return issue(response);
    const grant = grants.get(form.get("code") ?? "");
    grants.delete(form.get("code") ?? "");
    const challenge = createHash("sha256")
      .update(form.get("code_verifier") ?? "")
      .digest("base64url");
    if (grant?.challenge === challenge && grant.redirectUri === form.get("redirect_uri")) return issue(response);
    sendJson(response, 400, { error: "invalid_grant" });
  };

  const routes: Record<string, (request: IncomingMessage, response: ServerResponse) => unknown> = {
    "/.well-known/oauth-protected-resource/mcp": (_request, response) =>
      sendJson(response, 200, { resource: `${origin}/mcp`, authorization_servers: [origin] }),
    "/.well-known/oauth-authorization-server": (_request, response) =>
      sendJson(response, 200, {
        issuer: origin,
        authorization_endpoint: `${origin}/authorize`,
        token_endpoint: `${origin}/token`,
        registration_endpoint: `${origin}/register`,
        response_types_supported: ["code"],
        code_challenge_methods_supported: ["S256"],
        token_endpoint_auth_methods_supported: ["none"],
      }),
    "/register": async (request, response) => {
      const client = JSON.parse(await text(request));
      registrations.push(client.redirect_uris);
      sendJson(response, 201, { ...client, client_id: randomUUID() });
    },
    "/token": async (request, response) => exchange(new URLSearchParams(await text(request)), response),
    "/mcp": (request, response) => {
      if (valid.has(request.headers.authorization?.replace("Bearer ", "") ?? "")) return serveTools(request, response);
      response
        .writeHead(401, {
          "www-authenticate": `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource/mcp"`,
        })
        .end();
    },
  };

  origin = await listen(t, (request, response) => {
    const route = routes[new URL(request.url ?? "/", origin).pathname];
    if (route) void route(request, response);
    else response.writeHead(404).end();
  });

  const approve = (authorizationUrl: string) => {
    const query = new URL(authorizationUrl).searchParams;
    const code = `code-${randomUUID()}`;
    grants.set(code, { challenge: query.get("code_challenge")!, redirectUri: query.get("redirect_uri")! });
    return { code, state: query.get("state")!, callback: `/api/mcp/callback?code=${code}&state=${query.get("state")}` };
  };
  return {
    url: `${origin}/mcp`,
    origin,
    issued,
    registrations,
    approve,
    expireAccess: () => valid.clear(),
    revokeAll: () => (valid.clear(), refreshable.clear()),
  };
}
