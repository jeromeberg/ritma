import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { after, before } from "node:test";
import { docker, quietly } from "./docker.ts";
import { until } from "./app.ts";

const IMAGE = "ritma-test-mail";

export function mailServer() {
  const name = `ritma-test-mail-${process.pid}`;

  before(async () => {
    docker("build", "--quiet", "--tag", IMAGE, resolve(import.meta.dirname, "mail"));
    docker("run", "--detach", "--rm", "--name", name, IMAGE);
    await until("the mail server listens", () =>
      ["993", "465"].every((port) => docker("exec", name, "netstat", "-ltn").includes(`:${port} `)),
    );
  });
  after(() => quietly(() => docker("rm", "--force", name)));

  const inServer = (command: string, input = "") =>
    execFileSync("docker", ["exec", "--interactive", "--user", "mail", name, "sh", "-c", command], {
      input,
      encoding: "utf8",
      stdio: ["pipe", "pipe", "ignore"],
    });
  return {
    connection: { network: `container:${name}`, flags: ["--env", "NODE_TLS_REJECT_UNAUTHORIZED=0"] },
    deliver: (address: string, message: string) =>
      void inServer(`/usr/libexec/dovecot/dovecot-lda -d ${address}`, message.replaceAll("\n", "\r\n")),
    markSeen: (address: string, subject: string) =>
      void inServer(`doveadm flags add -u ${address} '\\Seen' mailbox INBOX subject '${subject}'`),
    received: (address: string) => inServer(`doveadm fetch -u ${address} text all`).replaceAll("\r\n", "\n"),
  };
}
