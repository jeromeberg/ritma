import { parentPort, workerData } from "node:worker_threads";
import { Readability } from "@mozilla/readability";
import { parseHTML } from "linkedom";

function tidy(text: string): string {
  return text
    .replace(/[ \t]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function readableText(html: string): string {
  const { document } = parseHTML(html);
  for (const element of document.querySelectorAll("script, style, noscript, template")) element.remove();
  const fallback = document.body?.textContent ?? "";
  const article = new Readability(document as unknown as Document).parse();
  return tidy([article?.title, article?.textContent || fallback].filter(Boolean).join("\n\n"));
}

parentPort?.postMessage(readableText(workerData as string));
