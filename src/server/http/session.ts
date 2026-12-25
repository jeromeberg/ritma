import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { APP_NAME } from "../../shared/app.ts";
import type { App } from "../app.ts";
import { CALLBACK_PATH } from "../mcp/signIns.ts";

const COOKIE = `${APP_NAME}_session`;
const SESSION_SECONDS = 30 * 24 * 60 * 60;
const MAX_FAILURES = 5;
const LOCKOUT_MS = 60_000;
const OPEN_ROUTES = new Set(["/api/login", "/api/session", CALLBACK_PATH]);

const credentials = z.object({ password: z.string() });

function sameText(a: string, b: string): boolean {
  const digest = (text: string) => createHash("sha256").update(text).digest();
  return timingSafeEqual(digest(a), digest(b));
}

function sign(password: string, expires: number): string {
  return `${expires}.${createHmac("sha256", password).update(`session:${expires}`).digest("base64url")}`;
}

function readCookie(request: FastifyRequest): string | undefined {
  const pairs = (request.headers.cookie ?? "").split(";").map((pair) => pair.trim().split("="));
  return pairs.find(([name]) => name === COOKIE)?.[1];
}

function hasSession(request: FastifyRequest, password: string | undefined): boolean {
  const cookie = readCookie(request);
  const expires = Number(cookie?.split(".")[0]);
  if (!password || !cookie || !(expires > Date.now())) return false;
  return sameText(cookie, sign(password, expires));
}

function comesFromApp(request: FastifyRequest): boolean {
  if (request.method === "GET" || request.method === "HEAD") return true;
  const { origin, host } = request.headers;
  return origin !== undefined && URL.canParse(origin) && new URL(origin).host === host;
}

function setCookie(value: string, seconds: number): string {
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${seconds}`;
}

export const loginPassword = ({ secrets }: App): string | undefined =>
  secrets.get("APP_PASSWORD") ?? (process.env.APP_PASSWORD || undefined);

export function registerSession(server: FastifyInstance, app: App) {
  let failures = 0;
  let lockedUntil = 0;
  const password = () => loginPassword(app);

  server.addHook("onRequest", async (request, reply) => {
    const route = request.routeOptions.url ?? "";
    if (!route.startsWith("/api/")) return;
    if (!comesFromApp(request)) return reply.code(403).send({ error: "This request does not come from the app" });
    if (OPEN_ROUTES.has(route) || hasSession(request, password())) return;
    return reply.code(401).send({ error: "Sign in first" });
  });

  server.get("/api/session", async (request) => ({ signedIn: hasSession(request, password()) }));

  server.post("/api/login", async (request, reply) => {
    if (Date.now() < lockedUntil) return reply.code(429).send({ error: "Too many attempts. Wait a minute." });
    const expected = password();
    if (!expected) return reply.code(503).send({ error: "Set APP_PASSWORD in secrets.env first" });
    if (!sameText(credentials.parse(request.body).password, expected)) {
      failures = (failures + 1) % MAX_FAILURES;
      if (failures === 0) lockedUntil = Date.now() + LOCKOUT_MS;
      return reply.code(401).send({ error: "Wrong password" });
    }
    failures = 0;
    reply.header("set-cookie", setCookie(sign(expected, Date.now() + SESSION_SECONDS * 1000), SESSION_SECONDS));
    return { signedIn: true };
  });

  server.post("/api/logout", async (_request, reply) => {
    reply.header("set-cookie", setCookie("", 0));
    return { signedIn: false };
  });
}
