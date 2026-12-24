import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { openConnection } from "../plugins/calendar/server/stores/caldavAccount.ts";

for (const status of [401, 403]) {
  test(`a sign-in refused with ${status} is reported without the password`, async (t) => {
    const server = createServer((_, response) => response.writeHead(status).end()).listen(0, "localhost");
    t.after(() => server.close());
    await once(server, "listening");
    const address = `http://localhost:${(server.address() as AddressInfo).port}`;
    const connection = openConnection({
      id: "a",
      kind: "caldav",
      user: "ada",
      server: address,
      password: "secret-word",
    });
    await assert.rejects(connection.calendars(), {
      message: "localhost refused the sign-in for ada. Check the user name and the password.",
    });
  });
}
