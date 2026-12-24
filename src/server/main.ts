import { homedir } from "node:os";
import { join } from "node:path";
import { APP_NAME } from "../shared/app.ts";
import { run } from "./run.ts";

await run({ dataDirectory: process.env.DATA_DIR ?? join(homedir(), `.${APP_NAME}`) });
