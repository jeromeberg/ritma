import type { ImageContent } from "@earendil-works/pi-ai";
import type { EntryRecord } from "@earendil-works/pi-durable";
import { fitImage } from "@earendil-works/pi-durable/images/fit";
import { createNodePhotonImages } from "@earendil-works/pi-durable/images/node";
import { imageLimits } from "@earendil-works/pi-durable/tools";
import { type ProviderCatalog, splitReference } from "./providers.ts";
import type { PreparedImage, ToolImage } from "./types.ts";

type ImagePreparer = (reference: string, bytes: Uint8Array, mimeType: string) => Promise<PreparedImage | undefined>;

export async function createImagePreparer(catalog: ProviderCatalog): Promise<ImagePreparer> {
  const processor = await createNodePhotonImages();
  return async (reference, bytes, mimeType) => {
    const { provider, modelId } = splitReference(reference);
    const fitted = await fitImage(bytes, mimeType, imageLimits(catalog.models.getModel(provider, modelId)), processor);
    if (fitted.kind === "omitted") return undefined;
    const { data, mimeType: type } = fitted.image;
    return { image: { data, mimeType: type }, notes: [...fitted.notes] };
  };
}

export function userImage(entry: EntryRecord | undefined, index: number): ToolImage | undefined {
  const message = entry?.model?.[0];
  if (message?.role !== "user" || typeof message.content === "string") return undefined;
  return message.content.filter((part): part is ImageContent => part.type === "image")[index];
}
