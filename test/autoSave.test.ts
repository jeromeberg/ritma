import assert from "node:assert/strict";
import { test } from "node:test";
import { createAutoSave } from "../src/client/autoSave.ts";

type Values = { name: string; description: string; tools: string[] };

function openForm() {
  let stored: Values = { name: "Coder", description: "", tools: [] };
  let shown = stored;
  let refusal = "";
  const requests: Partial<Values>[] = [];
  const form = createAutoSave<Values>(
    {
      load: async () => stored,
      async save(changes) {
        requests.push(changes);
        if (refusal) throw new Error(refusal);
        stored = { ...stored, ...changes };
        return stored;
      },
    },
    (values) => (shown = values),
  );
  return {
    form,
    requests,
    shown: () => shown,
    stored: () => stored,
    changeElsewhere: (values: Partial<Values>) => (stored = { ...stored, ...values }),
    refuse: (reason: string) => (refusal = reason),
  };
}

test("a change made during a save stays on the screen and is saved next", async () => {
  const { form, requests, shown, stored } = openForm();
  await form.load();
  const first = form.change({ name: "Reviewer" });
  await Promise.resolve();
  const second = form.change({ description: "Reads code" });
  assert.deepEqual(shown(), { name: "Reviewer", description: "Reads code", tools: [] });
  await Promise.all([first, second]);
  assert.deepEqual(requests, [{ name: "Reviewer" }, { description: "Reads code" }]);
  assert.deepEqual([shown(), stored()], [stored(), { name: "Reviewer", description: "Reads code", tools: [] }]);
});

test("changes that wait together are saved once", async () => {
  const { form, requests } = openForm();
  await form.load();
  await Promise.all([form.change({ name: "A" }), form.change({ name: "B" }), form.change({ tools: ["files"] })]);
  assert.deepEqual(requests, [{ name: "B", tools: ["files"] }]);
});

test("a change made elsewhere is kept", async () => {
  const { form, shown, stored, changeElsewhere } = openForm();
  await form.load();
  changeElsewhere({ tools: ["shell"] });
  await form.change({ name: "Reviewer" });
  assert.deepEqual([shown().tools, stored().name], [["shell"], "Reviewer"]);
});

test("a refused change stays on the screen and is sent again with the next one", async () => {
  const { form, shown, stored, refuse } = openForm();
  await form.load();
  refuse("no");
  await assert.rejects(form.change({ name: "Reviewer" }), /no/);
  assert.deepEqual([shown().name, stored().name], ["Reviewer", "Coder"]);
  refuse("");
  await form.change({ tools: ["files"] });
  assert.deepEqual(stored(), { name: "Reviewer", description: "", tools: ["files"] });
});
