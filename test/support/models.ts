import { strToU8, zipSync } from "three/addons/libs/fflate.module.js";

type Point = [number, number, number];

const CORNERS: Point[] = [
  [0, 0, 0],
  [10, 0, 0],
  [10, 20, 0],
  [0, 20, 0],
  [0, 0, 30],
  [10, 0, 30],
  [10, 20, 30],
  [0, 20, 30],
];
const FACES: Point[] = [
  [0, 2, 1],
  [0, 3, 2],
  [4, 5, 6],
  [4, 6, 7],
  [0, 1, 5],
  [0, 5, 4],
  [1, 2, 6],
  [1, 6, 5],
  [2, 3, 7],
  [2, 7, 6],
  [3, 0, 4],
  [3, 4, 7],
];

const lines = (rows: Point[], write: (row: Point) => string) => rows.map(write).join("\n");
const toBuffer = (bytes: Uint8Array) => Uint8Array.from(bytes).buffer;
const fromText = (text: string) => toBuffer(new TextEncoder().encode(text));

export const stlBox = () => {
  const bytes = Buffer.alloc(84 + FACES.length * 50);
  bytes.writeUInt32LE(FACES.length, 80);
  FACES.forEach((face, index) =>
    face
      .flatMap((corner) => CORNERS[corner]!)
      .forEach((value, place) => bytes.writeFloatLE(value, 84 + index * 50 + 12 + place * 4)),
  );
  return toBuffer(bytes);
};

export const objBox = () =>
  fromText(
    `${lines(CORNERS, (corner) => `v ${corner.join(" ")}`)}\n${lines(FACES, (face) => `f ${face.map((corner) => corner + 1).join(" ")}`)}\n`,
  );

export const plyBox = (faces = FACES) =>
  fromText(
    `ply\nformat ascii 1.0\nelement vertex 8\nproperty float x\nproperty float y\nproperty float z\nelement face ${faces.length}\nproperty list uchar int vertex_indices\nend_header\n${lines(CORNERS, (corner) => corner.join(" "))}\n${lines(faces, (face) => `3 ${face.join(" ")}`)}\n`,
  );

export const threeMfBox = (unit = "millimeter") => {
  const vertices = lines(CORNERS, ([x, y, z]) => `<vertex x="${x}" y="${y}" z="${z}"/>`);
  const triangles = lines(FACES, ([one, two, three]) => `<triangle v1="${one}" v2="${two}" v3="${three}"/>`);
  const model = `<?xml version="1.0"?><model unit="${unit}" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources><object id="1" type="model"><mesh><vertices>${vertices}</vertices><triangles>${triangles}</triangles></mesh></object></resources><build><item objectid="1"/></build></model>`;
  const relations =
    '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>';
  return toBuffer(zipSync({ "_rels/.rels": strToU8(relations), "3D/3dmodel.model": strToU8(model) }));
};

function padded(bytes: Buffer, filler: number): Buffer {
  return Buffer.concat([bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4, filler)]);
}

function chunk(type: string, content: Buffer): Buffer {
  const header = Buffer.alloc(8);
  header.writeUInt32LE(content.length, 0);
  header.write(type, 4, "latin1");
  return Buffer.concat([header, content]);
}

export const glbBox = ({ image, extensions = {} }: { image?: Buffer; extensions?: object } = {}) => {
  const positions = Buffer.from(new Float32Array(CORNERS.flat()).buffer);
  const texture = Buffer.from(new Float32Array(CORNERS.flatMap(([x, , z]) => [x / 10, z / 30])).buffer);
  const indices = Buffer.from(new Uint16Array(FACES.flat()).buffer);
  const parts = [positions, texture, indices, ...(image ? [padded(image, 0)] : [])];
  const views = parts.map((part, index) => ({
    buffer: 0,
    byteOffset: parts.slice(0, index).reduce((sum, { length }) => sum + length, 0),
    byteLength: part.length,
  }));
  const description = {
    asset: { version: "2.0" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    ...extensions,
    meshes: [
      { primitives: [{ attributes: { POSITION: 0, TEXCOORD_0: 1 }, indices: 2, ...(image ? { material: 0 } : {}) }] },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 8, type: "VEC3", min: [0, 0, 0], max: [10, 20, 30] },
      { bufferView: 1, componentType: 5126, count: 8, type: "VEC2" },
      { bufferView: 2, componentType: 5123, count: FACES.length * 3, type: "SCALAR" },
    ],
    bufferViews: views,
    buffers: [{ byteLength: parts.reduce((sum, { length }) => sum + length, 0) }],
    ...(image
      ? {
          images: [{ bufferView: 3, mimeType: "image/png" }],
          textures: [{ source: 0 }],
          materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0 } }],
        }
      : {}),
  };
  const body = Buffer.concat([
    chunk("JSON", padded(Buffer.from(JSON.stringify(description)), 0x20)),
    chunk("BIN\0", Buffer.concat(parts)),
  ]);
  const header = Buffer.alloc(12);
  header.write("glTF", 0, "latin1");
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + body.length, 8);
  return toBuffer(Buffer.concat([header, body]));
};
