import { type Object3D, TextureLoader } from "three";
import { type GLTFParser, GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const COMPRESSED = /DRACOLoader|MeshoptDecoder|KTX2Loader/;

function loadTexturesAsImages(parser: GLTFParser) {
  parser.textureLoader = new TextureLoader(parser.options.manager);
  return { name: "textures-as-images" };
}

export async function readGlb(data: ArrayBuffer): Promise<Object3D> {
  try {
    const { scene } = await new GLTFLoader().register(loadTexturesAsImages).parseAsync(data, "");
    return scene;
  } catch (error) {
    if (COMPRESSED.test(String(error)))
      throw new Error("It is compressed in a way this viewer does not support. Export it again without compression.");
    throw error;
  }
}
