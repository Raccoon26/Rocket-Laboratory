const id = (hex: string) => Uint8Array.from(hex.match(/../g)!, pair => Number.parseInt(pair, 16));
function uint(value: number, length = Math.max(1, Math.ceil(Math.log2(value + 1) / 8))) {
  const result = new Uint8Array(length);
  for (let i = length - 1; i >= 0; i--) { result[i] = value % 256; value = Math.floor(value / 256); }
  return result;
}
function size(value: number) {
  let width = 1;
  while (value >= 2 ** (7 * width) - 1) width++;
  return uint(2 ** (7 * width) + value, width);
}
const string = (value: string) => new TextEncoder().encode(value);
const float = (value: number) => {
  const result = new Uint8Array(8);
  new DataView(result.buffer).setFloat64(0, value);
  return result;
};
type Bytes = Uint8Array<ArrayBuffer>;
interface Element { readonly length: number; readonly parts: readonly Bytes[] }
function element(hex: string, ...body: readonly (Bytes | Element)[]): Element {
  const n = body.reduce((total, part) => total + part.length, 0);
  const tag = id(hex), width = size(n);
  return { length: tag.length + width.length + n, parts: [tag, width,
    ...body.flatMap(part => part instanceof Uint8Array ? [part] : part.parts)] };
}

export interface WebmFrame { readonly bytes: Bytes; readonly timestamp: number; readonly key: boolean }

// A single VP8 track. Timestamps and cue positions are relative to their enclosing segment.
export function vp8Webm(frames: readonly WebmFrame[], width: number, height: number, fps: number) {
  if (!frames[0]?.key) throw new Error("encode");
  const header = element("1A45DFA3", element("4286", uint(1)), element("42F7", uint(1)), element("42F2", uint(4)),
    element("42F3", uint(8)), element("4282", string("webm")), element("4287", uint(4)), element("4285", uint(2)));
  const info = element("1549A966", element("2AD7B1", uint(1_000_000)), element("4489", float(frames.length / fps * 1000)),
    element("4D80", string("Rocket Laboratory")), element("5741", string("Rocket Laboratory")));
  const tracks = element("1654AE6B", element("AE", element("D7", uint(1)), element("73C5", uint(1)), element("83", uint(1)),
    element("9C", uint(0)), element("86", string("V_VP8")), element("23E383", uint(Math.round(1e9 / fps))),
    element("E0", element("B0", uint(width)), element("BA", uint(height)))));
  const clusters: Element[] = [], cues: Element[] = [];
  let offset = info.length + tracks.length;
  for (let i = 0; i < frames.length;) {
    const start = Math.round(frames[i]!.timestamp / 1000);
    const blocks: Element[] = [];
    do {
      const frame = frames[i++]!;
      const time = Math.round(frame.timestamp / 1000) - start;
      blocks.push(element("A3", Uint8Array.of(0x81, time >>> 8, time & 255, frame.key ? 0x80 : 0), frame.bytes));
    } while (i < frames.length && !frames[i]!.key);
    const cluster = element("1F43B675", element("E7", uint(start)), ...blocks);
    cues.push(element("BB", element("B3", uint(start)), element("B7", element("F7", uint(1)), element("F1", uint(offset)))));
    offset += cluster.length;
    clusters.push(cluster);
  }
  const segment = element("18538067", info, tracks, ...clusters, element("1C53BB6B", ...cues));
  return new Blob([...header.parts, ...segment.parts], { type: "video/webm" });
}
