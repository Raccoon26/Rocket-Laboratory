import { createHash } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { extname, join } from "node:path";
import { deflateSync, gzipSync } from "node:zlib";

const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm",
  ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png" };
const optional = path => /^(gpu-check\.html|assets\/(?:gpu-check|webgpu|kernel-simd|compute-client|compute\.worker|inspect\.worker|browser)-[^/]+)$/u.test(path);

function crc(bytes) {
  let value = 0xffffffff;
  for (const byte of bytes) {
    value ^= byte;
    for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ (0xedb88320 & -(value & 1));
  }
  return (value ^ 0xffffffff) >>> 0;
}

function pngChunk(type, bytes) {
  const body = Buffer.concat([Buffer.from(type), bytes]);
  const head = Buffer.alloc(4), tail = Buffer.alloc(4);
  head.writeUInt32BE(bytes.length);
  tail.writeUInt32BE(crc(body));
  return Buffer.concat([head, body, tail]);
}

function icon(size) {
  const row = size * 3 + 1;
  const pixels = Buffer.alloc(row * size);
  // A small local orbit mark in the existing dark and blue palette.
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const a = (x / size - .5), b = (y / size - .5);
      const u = .8 * a + .6 * b, v = -.6 * a + .8 * b;
      const ring = Math.hypot(u / .31, v / .16);
      const color = Math.hypot(a, b) < .087 ? [240, 248, 255] :
        Math.abs(ring - 1) < .065 || Math.hypot(u - .255, v - .09) < .04 ? [131, 198, 255] : [17, 24, 39];
      pixels.set(color, y * row + x * 3 + 1);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pngChunk("IHDR", header),
    pngChunk("IDAT", deflateSync(pixels)), pngChunk("IEND", Buffer.alloc(0))]);
}

async function paths(directory, prefix = "") {
  const entries = await readdir(directory, { withFileTypes: true });
  const parts = await Promise.all(entries.map(item => item.isDirectory() ?
    paths(join(directory, item.name), prefix + item.name + "/") : prefix + item.name));
  return parts.flat().sort();
}

export async function addOfflineRelease(directory, base) {
  const worker = await readFile(fileURLToPath(new URL("./offline-worker.js", import.meta.url)));
  await Promise.all([192, 512].map(size => writeFile(join(directory, "icon-" + size + ".png"), icon(size))));
  await writeFile(join(directory, "rocket.webmanifest"), JSON.stringify({
    id: base, name: "Rocket Laboratory", short_name: "Rocket Lab", start_url: base, scope: base,
    display: "standalone", background_color: "#111827", theme_color: "#111827", lang: "en",
    icons: [192, 512].map(size => ({ src: "icon-" + size + ".png", sizes: size + "x" + size, type: "image/png", purpose: "any" })),
  }));
  const output = await paths(directory);
  const raw = await Promise.all(output.map(async path => ({ path, bytes: await readFile(join(directory, path)) })));
  const version = sha(JSON.stringify({ base, worker: sha(worker), files: raw.map(item => [item.path, sha(item.bytes)]) }));
  const files = await Promise.all(raw.map(async ({ path, bytes }) => {
    if (path.endsWith(".html")) {
      bytes = Buffer.from(bytes.toString("utf8").replace("</head>",
        '<meta name="rl-release" content="' + version + '">\n<link rel="manifest" href="./rocket.webmanifest">\n' +
        '<meta name="theme-color" content="#111827">\n<meta name="referrer" content="no-referrer">\n</head>'));
      await writeFile(join(directory, path), bytes);
    }
    const type = types[extname(path)];
    if (!type || !bytes.length) throw new Error("Unexpected output " + path);
    return { path, type, sha256: sha(bytes), bytes: bytes.length, gzip: gzipSync(bytes).length, required: !optional(path) };
  }));
  const compressed = files.filter(item => item.required).reduce((sum, item) => sum + item.gzip, 0);
  if (compressed > 3 * 1024 ** 2) throw new Error("Offline transfer budget exceeded");
  await writeFile(join(directory, "offline-release.json"), JSON.stringify({ schema: 1, projectSchema: 2, base, version, files }));
  await writeFile(join(directory, "rl-sw.js"), worker);
  console.log(base + " offline assets " + files.filter(item => item.required).length + ", gzip " + compressed + " B");
}
