import { resolve } from "node:path";
import { after, before } from "node:test";
import { until } from "./app.ts";
import { docker, quietly } from "./docker.ts";

const IMAGE = "ritma-test-caldav";
const REQUEST = `
import base64, sys, urllib.request
method, path, body = sys.argv[1:4]
request = urllib.request.Request("http://localhost:5232" + path, method=method, data=body.encode() or None)
request.add_header("Authorization", "Basic " + base64.b64encode(b"ada:secret").decode())
request.add_header("Content-Type", "text/calendar" if method == "PUT" else "application/xml")
print(urllib.request.urlopen(request).read().decode())`;

export function caldavServer() {
  const name = `ritma-test-caldav-${process.pid}`;
  const request = (method: string, path: string, body = "") =>
    docker("exec", name, "python3", "-c", REQUEST, method, path, body).replaceAll("\r\n", "\n");

  before(async () => {
    docker("build", "--quiet", "--tag", IMAGE, resolve(import.meta.dirname, "caldav"));
    docker("run", "--detach", "--rm", "--name", name, IMAGE);
    await until("the calendar server listens", () => docker("exec", name, "netstat", "-ltn").includes(":5232 "));
  });
  after(() => quietly(() => docker("rm", "--force", name)));

  return {
    network: `container:${name}`,
    addCalendar: (id: string, title: string, kind = "VEVENT") =>
      request(
        "MKCALENDAR",
        `/ada/${id}/`,
        `<?xml version="1.0"?><C:mkcalendar xmlns:C="urn:ietf:params:xml:ns:caldav" xmlns:D="DAV:" xmlns:A="http://apple.com/ns/ical/"><D:set><D:prop><D:displayname>${title}</D:displayname><A:calendar-color>#FF2968FF</A:calendar-color><C:supported-calendar-component-set><C:comp name="${kind}"/></C:supported-calendar-component-set></D:prop></D:set></C:mkcalendar>`,
      ),
    put: (path: string, lines: string[]) =>
      request(
        "PUT",
        `/ada/${path}`,
        ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Phone//EN", ...lines, "END:VCALENDAR", ""].join("\r\n"),
      ),
    read: (path: string) => request("GET", `/ada/${path}`),
  };
}
