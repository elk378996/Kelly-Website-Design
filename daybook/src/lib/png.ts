import { deflateSync } from "node:zlib";

function crc32(buf: Buffer): number {
  let crc = ~0;
  for (let i = 0; i < buf.length; i += 1) {
    crc ^= buf[i];
    for (let k = 0; k < 8; k += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return ~crc >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), 8 + data.length);
  return out;
}

export function encodePng(
  width: number,
  height: number,
  pixel: (x: number, y: number) => [number, number, number, number],
): Buffer {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const row = y * (width * 4 + 1);
    raw[row] = 0;
    for (let x = 0; x < width; x += 1) {
      const [r, g, b, a] = pixel(x, y);
      const i = row + 1 + x * 4;
      raw[i] = r;
      raw[i + 1] = g;
      raw[i + 2] = b;
      raw[i + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

export function appIcon(size: number): Buffer {
  return encodePng(size, size, (x, y) => {
    const nx = (x + 0.5) / size - 0.5;
    const ny = (y + 0.5) / size - 0.5;
    const d = Math.hypot(nx, ny);
    if (d > 0.46) return [0, 0, 0, 0];
    const sun = Math.hypot(nx, ny + 0.08);
    if (sun < 0.11) return [255, 255, 255, 255];
    if (ny > 0.08 && ny < 0.2 && Math.abs(nx) < 0.24) return [255, 255, 255, 255];
    return [39, 95, 144, 255];
  });
}

export function samplePlate(): Buffer {
  return encodePng(640, 480, (x, y) => {
    const nx = (x - 320) / 280;
    const ny = (y - 250) / 200;
    const bowl = Math.hypot(nx, ny);
    if (bowl > 1.05) return [243, 246, 249, 255];
    if (bowl > 0.86) return [39, 95, 144, 255];
    const fruit = Math.hypot(nx - 0.15, ny + 0.05);
    if (fruit < 0.28) return [226, 154, 92, 255];
    if (Math.hypot(nx + 0.22, ny + 0.02) < 0.22) return [122, 158, 90, 255];
    return [255, 250, 244, 255];
  });
}
