import { useEffect, useState } from "react";
import { imageBytes, pngDimensions, sha256, storageLimits, validPixels } from "@rocket-laboratory/contracts/project";
import type { ProjectImage } from "@rocket-laboratory/contracts/project";

function jpegDimensions(bytes: Uint8Array) {
  if (bytes[0] !== 255 || bytes[1] !== 216) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  let cursor = 2;
  while (cursor + 4 <= bytes.length && bytes[cursor] === 255) {
    const marker = bytes[++cursor]!;
    if (marker === 255) continue;
    cursor++;
    const length = view.getUint16(cursor);
    if (length < 2 || cursor + length > bytes.length || marker === 218 || marker === 217) return null;
    if ([192, 193, 194].includes(marker) && length >= 8) return { width: view.getUint16(cursor + 5), height: view.getUint16(cursor + 3) };
    cursor += length;
  }
  return null;
}

export async function readLocalImage(file: File): Promise<ProjectImage> {
  if (file.size > storageLimits.imageInput || file.size < 8) throw new RangeError("image.bytes");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const png = pngDimensions(bytes);
  const size = png ?? jpegDimensions(bytes);
  if (!size || !validPixels(size.width, size.height)) throw new RangeError("image.pixels");
  const image = await createImageBitmap(new Blob([bytes], { type: png ? "image/png" : "image/jpeg" }));
  let canvas: HTMLCanvasElement | undefined;
  try {
    if (!validPixels(image.width, image.height)) throw new RangeError("image.pixels");
    const factor = Math.min(1, 512 / Math.max(image.width, image.height));
    canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.floor(image.width * factor));
    canvas.height = Math.max(1, Math.floor(image.height * factor));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("image.canvas");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(resolve => canvas!.toBlob(resolve, "image/png"));
    if (!blob || blob.size > storageLimits.image) throw new RangeError("image.bytes");
    const content = new Uint8Array(await blob.arrayBuffer());
    const digest = await sha256(content);
    const blocks = [];
    for (let i = 0; i < content.length; i += 8192) blocks.push(String.fromCharCode(...content.subarray(i, i + 8192)));
    return { id: "local-" + digest.slice(0, 48), sha256: digest, png: btoa(blocks.join("")), width: canvas.width, height: canvas.height };
  } finally {
    image.close();
    if (canvas) canvas.width = canvas.height = 0;
  }
}

export async function verifyLocalImages(assets: readonly ProjectImage[]) {
  for (const asset of assets) {
    const image = await createImageBitmap(new Blob([imageBytes(asset)], { type: "image/png" }));
    try { if (image.width !== asset.width || image.height !== asset.height) throw new RangeError("image.pixels"); }
    finally { image.close(); }
  }
}

const empty = new Map<string, ImageBitmap>();
export function useDecodedLogos(assets: readonly ProjectImage[]) {
  const [logos, setLogos] = useState<ReadonlyMap<string, ImageBitmap>>(empty);
  useEffect(() => {
    setLogos(empty);
    if (!assets.length) return;
    const images = new Map<string, ImageBitmap>();
    let open = true;
    for (const asset of assets) {
      void createImageBitmap(new Blob([imageBytes(asset)], { type: "image/png" })).then(image => {
        if (!open) image.close();
        else { images.set(asset.id, image); setLogos(new Map(images)); }
      }).catch(() => {});
    }
    return () => { open = false; for (const image of images.values()) image.close(); };
  }, [assets]);
  return logos;
}
