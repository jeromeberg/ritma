import { z } from "zod";
import type { ToolDefinition } from "../runtime/types.ts";
import { builtinTool } from "./define.ts";
import { markUntrusted } from "./untrusted.ts";

type SearchResult = { title: string; url: string; excerpt: string };
type SearchBackend = (query: string, maxResults: number, signal: AbortSignal) => Promise<SearchResult[]>;

const tavilyResponse = z.object({
  results: z.array(z.object({ title: z.string(), url: z.string(), content: z.string() })),
});

export function tavilyBackend(apiKey: () => string | undefined, baseUrl = "https://api.tavily.com"): SearchBackend {
  return async (query, maxResults, signal) => {
    const key = apiKey();
    if (!key) throw new Error("The search key is missing from secrets.env");
    const response = await fetch(`${baseUrl}/search`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({ query, max_results: maxResults }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]),
    });
    if (!response.ok) throw new Error(`Search failed with status ${response.status}`);
    const { results } = tavilyResponse.parse(await response.json());
    return results.map(({ title, url, content }) => ({ title, url, excerpt: content }));
  };
}

export function webSearchTool(search: SearchBackend): ToolDefinition {
  return builtinTool({
    name: "web_search",
    description: "Search the web. Returns titles, addresses and excerpts.",
    parameters: z.object({ query: z.string().min(1), max_results: z.number().int().min(1).max(10).default(5) }),
    effect: "none",
    repeatable: true,
    async execute({ query, max_results }, { signal }) {
      const results = await search(query, max_results, signal);
      if (results.length === 0) return { text: "No results." };
      const listing = results.map(({ title, url, excerpt }) => `${title}\n${url}\n${excerpt}`).join("\n\n");
      return { text: markUntrusted("web search", listing) };
    },
  });
}
