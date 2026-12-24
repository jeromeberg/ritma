import { createServer, type RequestListener } from "node:http";
import type { AddressInfo } from "node:net";
import type { TestContext } from "node:test";

export async function listen(t: TestContext, handle: RequestListener, address = "127.0.0.1"): Promise<string> {
  const http = createServer(handle);
  await new Promise<void>((resolve) => http.listen(0, address, resolve));
  t.after(() => {
    http.closeAllConnections();
    http.close();
  });
  return `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
}
