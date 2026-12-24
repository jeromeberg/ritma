import type { TestContext } from "node:test";
import type { App } from "../../src/server/app.ts";
import { createServer } from "../../src/server/http/server.ts";

export async function openSignedInServer(t: TestContext, app: App, password: string) {
  const server = await createServer(app);
  t.after(() => server.close());
  const headers: Record<string, string> = { host: "localhost", origin: "http://localhost" };
  const call = async (method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", url: string, payload?: object) => {
    const response = await server.inject({ method, url, headers, ...(payload ? { payload } : {}) });
    return { status: response.statusCode, body: response.body, raw: response.rawPayload, headers: response.headers };
  };
  const login = await call("POST", "/api/login", { password });
  headers.cookie = String(login.headers["set-cookie"]).split(";")[0]!;
  return { server, call, cookie: headers.cookie };
}
