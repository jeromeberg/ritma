import { lookup as resolveHost } from "node:dns";
import { get as httpGet, type IncomingMessage } from "node:http";
import { get as httpsGet } from "node:https";
import { isIP, type LookupFunction } from "node:net";
import { isPublicAddress } from "./publicAddress.ts";

const MAX_REDIRECTS = 5;
const MAX_BYTES = 5_000_000;
const TIMEOUT_MS = 30_000;

export type FetchedPage = { url: string; contentType: string; body: string };
export type AddressCheck = (address: string) => boolean;

function guardedLookup(isAllowed: AddressCheck): LookupFunction {
  return (hostname, options, callback) => {
    resolveHost(hostname, { ...options, all: true }, (error, addresses) => {
      if (error) return callback(error, "", 0);
      const refused = addresses.find(({ address }) => !isAllowed(address));
      const first = addresses[0];
      if (refused || !first) return callback(new Error(`${hostname} points to a private address`), "", 0);
      if (options.all) return callback(null, addresses);
      callback(null, first.address, first.family);
    });
  };
}

function checkUrl(url: URL, isAllowed: AddressCheck) {
  if (url.protocol !== "http:" && url.protocol !== "https:")
    throw new Error("Only http and https addresses can be fetched");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) && !isAllowed(host)) throw new Error(`${host} is a private address`);
}

function request(url: URL, isAllowed: AddressCheck, signal: AbortSignal): Promise<IncomingMessage> {
  const get = url.protocol === "https:" ? httpsGet : httpGet;
  const headers = {
    "user-agent": "Mozilla/5.0 (compatible; personal-agent)",
    accept: "text/html,text/*,application/json;q=0.9,*/*;q=0.5",
    "accept-encoding": "identity",
  };
  return new Promise((resolve, reject) => {
    get(url, { headers, signal, agent: false, lookup: guardedLookup(isAllowed) }, resolve).on("error", reject);
  });
}

async function readBody(response: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of response as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new Error(`The page is larger than ${MAX_BYTES} bytes`);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

export async function fetchPublicPage(
  address: string,
  signal: AbortSignal,
  isAllowed: AddressCheck = isPublicAddress,
): Promise<FetchedPage> {
  const limited = AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]);
  let url = new URL(address);
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
    checkUrl(url, isAllowed);
    const response = await request(url, isAllowed, limited);
    const status = response.statusCode ?? 0;
    if (status >= 300 && status < 400 && response.headers.location) {
      response.destroy();
      url = new URL(response.headers.location, url);
      continue;
    }
    if (status >= 400) {
      response.destroy();
      throw new Error(`The page answered with status ${status}`);
    }
    return { url: url.href, contentType: response.headers["content-type"] ?? "", body: await readBody(response) };
  }
  throw new Error("Too many redirects");
}
