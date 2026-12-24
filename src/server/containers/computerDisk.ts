import { APP_NAME } from "../../shared/app.ts";
import type { ComputerSnapshot } from "../../shared/computer.ts";
import { docker, dockerOrThrow } from "./docker.ts";

const MAIN_COMMAND = "sleep infinity";
const MEASURE_SECONDS = 20;
const SNAPSHOT_REPOSITORY = `${APP_NAME}-snapshot`;

const sum = (numbers: number[]) => numbers.reduce((total, number) => total + number, 0);

async function committedLayers(image: string): Promise<number[]> {
  const text = await dockerOrThrow([
    "history",
    "--human=false",
    "--no-trunc",
    "--format",
    "{{.Size}} {{.CreatedBy}}",
    image,
  ]);
  return text
    .split("\n")
    .filter((line) => line.endsWith(` ${MAIN_COMMAND}`))
    .map((line) => Number(line.split(" ")[0]));
}

export const snapshotName = (owner: string, id: string) => `${SNAPSHOT_REPOSITORY}:${owner}.${id}`;

export async function listSnapshots(owner: string): Promise<ComputerSnapshot[]> {
  const text = await dockerOrThrow([
    "image",
    "ls",
    "--filter",
    `reference=${SNAPSHOT_REPOSITORY}:${owner}.*`,
    "--format",
    "{{.Tag}}",
  ]);
  const ids = text
    .split("\n")
    .filter(Boolean)
    .map((tag) => tag.slice(tag.lastIndexOf(".") + 1));
  const describe = async (id: string) => ({
    id,
    createdAt: Number(id),
    bytes: (await committedLayers(snapshotName(owner, id)))[0] ?? 0,
  });
  return (await Promise.all(ids.map(describe))).sort((a, b) => b.createdAt - a.createdAt);
}

export async function systemBytes(container: string): Promise<number> {
  const [size, image = ""] = (
    await dockerOrThrow(["container", "inspect", "--size", "--format", "{{.SizeRw}} {{.Image}}", container])
  ).split(" ");
  return Number(size) + sum(await committedLayers(image));
}

export async function workspaceBytes(container: string): Promise<number | null> {
  const { stdout } = await docker(
    [
      "exec",
      "--user",
      "0:0",
      container,
      "timeout",
      String(MEASURE_SECONDS),
      "du",
      "--summarize",
      "--one-file-system",
      "--block-size=1",
      "/workspace",
    ],
    { timeoutSeconds: MEASURE_SECONDS },
  );
  const bytes = Number(stdout.split("\t")[0] || NaN);
  return Number.isFinite(bytes) ? bytes : null;
}
