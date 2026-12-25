import { APP_NAME } from "../shared/app.ts";
import { type AppOptions, openApp } from "./app.ts";
import { createServer } from "./http/server.ts";
import { loginPassword } from "./http/session.ts";

const DEFAULT_PORT = 4310;

export async function run(options: AppOptions) {
  const app = await openApp(options);
  const server = await createServer(app);
  const address = await server.listen({
    port: Number(process.env.PORT ?? DEFAULT_PORT),
    host: process.env.HOST ?? "127.0.0.1",
  });
  console.log(`${APP_NAME} is running at ${address}`);
  console.log(`Data directory: ${options.dataDirectory}`);
  if (!loginPassword(app)) console.log(`Set APP_PASSWORD in ${options.dataDirectory}/secrets.env before signing in`);

  const stop = async () => {
    await server.close();
    await app.close();
    process.exit(0);
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
}
