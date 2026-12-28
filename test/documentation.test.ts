import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { SIDEBAR } from "../docs/.vitepress/sidebar.ts";
import { documentationTools } from "../src/server/tools/documentation.ts";

const GUIDE = new URL("../docs/guide/", import.meta.url);
const files = readdirSync(GUIDE).filter((file) => file.endsWith(".md"));
const topics = files.map((file) => file.slice(0, -".md".length)).sort();

test("every page of the guide is in the sidebar of the website", () => {
  const listed = SIDEBAR.flatMap(({ items }) => items.map(({ link }) => link.replace("/guide/", "")));
  assert.deepEqual(listed.sort(), topics);
});

test("every page tells agents what it is about", () => {
  const [tool] = documentationTools();
  for (const topic of topics) {
    const description = /^---\ndescription: (.+)\n---\n/.exec(readFileSync(new URL(`${topic}.md`, GUIDE), "utf8"))?.[1];
    assert.ok(description, `${topic} has no description`);
    assert.ok(tool?.description.includes(`- ${topic}: ${description}`), `${topic} is not offered to agents`);
  }
});
