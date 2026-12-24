import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual, parseEnv } from "node:util";
import { SECRETS_FILE } from "../../shared/configFiles.ts";
import { UserError } from "../errors.ts";
import { writeWhole } from "./writeWhole.ts";

export type Secrets = { get(name: string): string | undefined; set(name: string, value: string): void };

const QUOTES = ["'", '"', "`"];
const PRIVATE_MODE = 0o600;

function replaceValue(text: string, name: string, value: string): string {
  const quote = QUOTES.find((each) => !value.includes(each)) ?? "'";
  const line = `${name}=${quote}${value}${quote}`;
  const existing = new RegExp(`^[ \\t]*(export[ \\t]+)?${name}[ \\t]*=.*$`, "gm");
  const replaced = text.replace(existing, () => line);
  const updated = replaced.includes(line) ? replaced : `${text}${text && !text.endsWith("\n") ? "\n" : ""}${line}\n`;
  if (!isDeepStrictEqual({ ...parseEnv(updated) }, { ...parseEnv(text), [name]: value })) {
    throw new UserError(`${SECRETS_FILE} could not be changed safely. Set ${name} there yourself.`);
  }
  return updated;
}

export function openSecrets(directory: string): Secrets {
  const path = join(directory, SECRETS_FILE);
  const read = () => (existsSync(path) ? readFileSync(path, "utf8") : "");
  return {
    get: (name) => parseEnv(read())[name] || undefined,
    set: (name, value) => writeWhole(path, replaceValue(read(), name, value), PRIVATE_MODE),
  };
}
