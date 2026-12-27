import {
  Box3,
  type BufferGeometry,
  DoubleSide,
  Loader,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Points,
  PointsMaterial,
  Vector3,
} from "three";
import { ThreeMFLoader } from "three/addons/loaders/3MFLoader.js";
import { OBJLoader } from "three/addons/loaders/OBJLoader.js";
import { PLYLoader } from "three/addons/loaders/PLYLoader.js";
import { STLLoader } from "three/addons/loaders/STLLoader.js";
import { messageOf } from "../../common/view/useAction.ts";
import { readGlb } from "./readGlb.ts";
import { unitOf3mf } from "./unitOf3mf.ts";

export type UpAxis = "y" | "z";
export type Model = { object: Object3D; up: UpAxis; size: Vector3; triangles: number; unit?: string };
type Content = Pick<Model, "object" | "up" | "unit">;

const PLAIN_COLOR = "#7d8ca8";
const POINT_PIXELS = 4;

const toText = (data: ArrayBuffer) => new TextDecoder().decode(data);

function colorsOf(geometry: BufferGeometry) {
  const vertexColors = geometry.hasAttribute("color");
  return { color: vertexColors ? "white" : PLAIN_COLOR, vertexColors };
}

const surfaceOf = (geometry: BufferGeometry) =>
  new MeshStandardMaterial({ ...colorsOf(geometry), roughness: 0.65, side: DoubleSide });

function drawSurface(geometry: BufferGeometry): Mesh {
  if (!geometry.hasAttribute("normal")) geometry.computeVertexNormals();
  return new Mesh(geometry, surfaceOf(geometry));
}

function drawPoints(geometry: BufferGeometry): Points {
  return new Points(
    geometry,
    new PointsMaterial({ ...colorsOf(geometry), size: POINT_PIXELS, sizeAttenuation: false }),
  );
}

function paintSurfaces(object: Object3D, needsPaint: (surface: Mesh) => boolean): Object3D {
  object.traverse((part) => {
    if (part instanceof Mesh && needsPaint(part)) part.material = surfaceOf(part.geometry);
  });
  return object;
}

const isUnpainted = ({ material }: Mesh) => !Array.isArray(material) && material.name === Loader.DEFAULT_MATERIAL_NAME;

function readPly(data: ArrayBuffer): Object3D {
  const geometry = new PLYLoader().parse(data);
  return geometry.index ? drawSurface(geometry) : drawPoints(geometry);
}

const READERS: Record<string, (data: ArrayBuffer) => Content | Promise<Content>> = {
  stl: (data) => ({ object: drawSurface(new STLLoader().parse(data)), up: "z" }),
  "3mf": (data) => ({
    object: paintSurfaces(new ThreeMFLoader().parse(data), isUnpainted),
    up: "z",
    unit: unitOf3mf(data),
  }),
  ply: (data) => ({ object: readPly(data), up: "z" }),
  obj: (data) => ({ object: paintSurfaces(new OBJLoader().parse(toText(data)), () => true), up: "y" }),
  glb: async (data) => ({ object: await readGlb(data), up: "y", unit: "m" }),
};

function countTriangles(object: Object3D): number {
  let corners = 0;
  object.traverse((part) => {
    if (part instanceof Mesh)
      corners += part.geometry.index?.count ?? part.geometry.getAttribute("position")?.count ?? 0;
  });
  return Math.floor(corners / 3);
}

export async function readModel(name: string, data: ArrayBuffer): Promise<Model> {
  const read = READERS[name.split(".").at(-1)?.toLowerCase() ?? ""];
  if (!read) throw new Error(`${name} is not a 3D file that can be shown here.`);
  const content = await Promise.resolve(data)
    .then(read)
    .catch((error) => {
      throw new Error(`${name} could not be read. ${messageOf(error)}`);
    });
  const box = new Box3().setFromObject(content.object, true);
  const size = box.getSize(new Vector3());
  if (box.isEmpty() || !Number.isFinite(size.length())) throw new Error(`${name} contains nothing that can be shown.`);
  return { ...content, size, triangles: countTriangles(content.object) };
}
