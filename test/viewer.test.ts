import assert from "node:assert/strict";
import { test } from "node:test";
import { DOMParser } from "linkedom";
import { describeModel } from "../plugins/3d-viewer/view/describeModel.ts";
import { readModel } from "../plugins/3d-viewer/view/model.ts";
import { glbBox, objBox, plyBox, stlBox, threeMfBox } from "./support/models.ts";

Object.assign(globalThis, { DOMParser });

const describe = async (name: string, data: ArrayBuffer) => describeModel(await readModel(name, data));

test("every file type shows its size, its unit and its triangles", async () => {
  const withoutUnit = "10 × 20 × 30 (the file names no unit), 12 triangles";
  assert.equal(await describe("box.stl", stlBox()), withoutUnit);
  assert.equal(await describe("Box.OBJ", objBox()), withoutUnit);
  assert.equal(await describe("box.ply", plyBox()), withoutUnit);
  assert.equal(await describe("box.glb", glbBox()), "10 × 20 × 30 m, 12 triangles");
  assert.equal(await describe("box.3mf", threeMfBox()), "10 × 20 × 30 mm, 12 triangles");
  assert.equal(await describe("box.3mf", threeMfBox("inch")), "10 × 20 × 30 in, 12 triangles");
  assert.equal(await describe("scan.ply", plyBox([])), "10 × 20 × 30 (the file names no unit), points only");
});

test("files for printing stand on Z, others on Y", async () => {
  const files: [string, ArrayBuffer][] = [
    ["a.stl", stlBox()],
    ["a.3mf", threeMfBox()],
    ["a.ply", plyBox()],
    ["a.obj", objBox()],
    ["a.glb", glbBox()],
  ];
  assert.deepEqual(await Promise.all(files.map(async ([name, data]) => (await readModel(name, data)).up)), [
    "z",
    "z",
    "z",
    "y",
    "y",
  ]);
});

test("a file that cannot be shown says why", async () => {
  const text = (content: string) => new TextEncoder().encode(content).buffer;
  await assert.rejects(readModel("notes.txt", text("hello")), /notes\.txt is not a 3D file/);
  await assert.rejects(readModel("empty.obj", text("# nothing\n")), /contains nothing that can be shown/);
  await assert.rejects(readModel("broken.glb", text("this is not a glb file")), /broken\.glb could not be read/);
  await assert.rejects(readModel("broken.3mf", text("this is not a zip")), /broken\.3mf could not be read/);
  await assert.rejects(
    readModel(
      "small.glb",
      glbBox({
        extensions: {
          extensionsRequired: ["KHR_draco_mesh_compression"],
          extensionsUsed: ["KHR_draco_mesh_compression"],
        },
      }),
    ),
    /compressed in a way this viewer does not support/,
  );
});
