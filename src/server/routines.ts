import { type Document, isMap, isScalar } from "yaml";
import type { RoutineInput } from "../shared/types.ts";
import type { App } from "./app.ts";
import { editYaml } from "./config/editYaml.ts";
import type { Routine } from "./config/schema.ts";
import { UserError } from "./errors.ts";
import { requireModel } from "./models.ts";
import { slugFrom } from "../shared/slug.ts";

const FILE = "routines.yaml";
const SUFFIX_ROOM = 26;
const DEFAULTS: Partial<Record<keyof RoutineInput, unknown>> = {
  schedule: null,
  on: null,
  model: null,
  enabled: true,
  report_to_chat: false,
};

export function routineOf(app: App, agentId: string, id: string): Routine {
  const routines = app.config.agents.get(agentId)?.routines ?? {};
  const routine = Object.hasOwn(routines, id) ? routines[id] : undefined;
  if (!routine) throw new UserError(`The routine ${id} does not exist`);
  return routine;
}

function editRoutines(app: App, agentId: string, change: (document: Document) => void, author: string): Promise<void> {
  return app.config.editFile(agentId, FILE, editYaml(FILE, change), author);
}

function keyOf(document: Document, id: string): unknown {
  if (!isMap(document.contents)) return undefined;
  const keys = document.contents.items.map(({ key }) => (isScalar(key) ? key.value : key));
  return keys.find((key) => String(key) === id);
}

function freeId(document: Document, title: string): string {
  const base = slugFrom(title) || "routine";
  let id = base;
  for (let number = 2; keyOf(document, id) !== undefined; number++)
    id = `${base.slice(0, SUFFIX_ROOM).replace(/-$/, "")}-${number}`;
  return id;
}

function writeFields(document: Document, id: unknown, fields: Partial<RoutineInput>) {
  for (const [name, value] of Object.entries(fields)) {
    if (value === undefined) continue;
    if (value === DEFAULTS[name as keyof RoutineInput]) document.deleteIn([id, name]);
    else document.setIn([id, name], value);
  }
}

function writeNewRoutine(document: Document, { title, schedule, on, task, ...options }: RoutineInput): string {
  const id = freeId(document, title);
  if (isMap(document.contents) && document.contents.items.length === 0) document.contents.flow = false;
  document.setIn([id], document.createNode({ title, ...(on ? { on } : { schedule }), task }));
  writeFields(document, id, options);
  return id;
}

export async function createRoutine(
  app: App,
  agentId: string,
  routine: RoutineInput,
  author = "user",
): Promise<string> {
  requireModel(app, routine.model);
  let id = "";
  await editRoutines(
    app,
    agentId,
    (document) => {
      id = writeNewRoutine(document, routine);
    },
    author,
  );
  return id;
}

export async function changeRoutine(
  app: App,
  agentId: string,
  id: string,
  changes: Partial<RoutineInput>,
  author = "user",
) {
  routineOf(app, agentId, id);
  requireModel(app, changes.model);
  await editRoutines(
    app,
    agentId,
    (document) => {
      const key = keyOf(document, id);
      if (key === undefined) throw new UserError(`The routine ${id} does not exist`);
      writeFields(document, key, changes);
    },
    author,
  );
}

export async function removeRoutine(app: App, agentId: string, id: string) {
  routineOf(app, agentId, id);
  await editRoutines(app, agentId, (document) => void document.deleteIn([keyOf(document, id)]), "user");
}
