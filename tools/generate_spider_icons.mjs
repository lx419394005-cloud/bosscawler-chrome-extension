import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');
const outputDir = path.join(repoRoot, 'assets');
fs.mkdirSync(outputDir, { recursive: true });

const sizes = [16, 32, 48, 128];

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function createCanvas(size) {
  const data = Buffer.alloc(size * size * 4, 0);
  return { size, data };
}

function setPixel(canvas, x, y, color) {
  if (x < 0 || y < 0 || x >= canvas.size || y >= canvas.size) return;
  const i = (Math.floor(y) * canvas.size + Math.floor(x)) * 4;
  const srcA = (color.a ?? 255) / 255;
  const dstA = canvas.data[i + 3] / 255;
  const outA = srcA + dstA * (1 - srcA);
  if (outA <= 0) return;

  const srcR = color.r ?? 0;
  const srcG = color.g ?? 0;
  const srcB = color.b ?? 0;

  const dstR = canvas.data[i];
  const dstG = canvas.data[i + 1];
  const dstB = canvas.data[i + 2];

  canvas.data[i] = Math.round((srcR * srcA + dstR * dstA * (1 - srcA)) / outA);
  canvas.data[i + 1] = Math.round((srcG * srcA + dstG * dstA * (1 - srcA)) / outA);
  canvas.data[i + 2] = Math.round((srcB * srcA + dstB * dstA * (1 - srcA)) / outA);
  canvas.data[i + 3] = Math.round(outA * 255);
}

function drawCircle(canvas, cx, cy, r, color) {
  const minX = Math.floor(cx - r - 1);
  const maxX = Math.ceil(cx + r + 1);
  const minY = Math.floor(cy - r - 1);
  const maxY = Math.ceil(cy + r + 1);

  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > r + 1) continue;
      const aa = clamp(1 - (d - r), 0, 1);
      if (aa <= 0) continue;
      setPixel(canvas, x, y, { ...color, a: Math.round((color.a ?? 255) * aa) });
    }
  }
}

function drawSegment(canvas, x1, y1, x2, y2, width, color) {
  const half = width / 2;
  const minX = Math.floor(Math.min(x1, x2) - half - 1);
  const maxX = Math.ceil(Math.max(x1, x2) + half + 1);
  const minY = Math.floor(Math.min(y1, y2) - half - 1);
  const maxY = Math.ceil(Math.max(y1, y2) + half + 1);

  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy || 1;

  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const px = x + 0.5;
      const py = y + 0.5;
      const t = clamp(((px - x1) * dx + (py - y1) * dy) / len2, 0, 1);
      const nx = x1 + t * dx;
      const ny = y1 + t * dy;
      const dist = Math.hypot(px - nx, py - ny);
      if (dist > half + 1) continue;
      const aa = clamp(1 - (dist - half), 0, 1);
      if (aa <= 0) continue;
      setPixel(canvas, x, y, { ...color, a: Math.round((color.a ?? 255) * aa) });
    }
  }
}

function drawPolyline(canvas, points, width, color) {
  for (let i = 0; i < points.length - 1; i += 1) {
    const p1 = points[i];
    const p2 = points[i + 1];
    drawSegment(canvas, p1.x, p1.y, p2.x, p2.y, width, color);
  }
}

function spiderPoints(size) {
  const s = size;
  const sx = (v) => v * s;
  const sy = (v) => v * s;

  return {
    abdomen: { x: sx(0.5), y: sy(0.62), r: s * 0.22 },
    head: { x: sx(0.5), y: sy(0.44), r: s * 0.16 },
    eyeL: { x: sx(0.45), y: sy(0.42), r: s * 0.038 },
    eyeR: { x: sx(0.55), y: sy(0.42), r: s * 0.038 },
    pupilL: { x: sx(0.448), y: sy(0.422), r: s * 0.018 },
    pupilR: { x: sx(0.552), y: sy(0.422), r: s * 0.018 },
    cheekL: { x: sx(0.41), y: sy(0.47), r: s * 0.022 },
    cheekR: { x: sx(0.59), y: sy(0.47), r: s * 0.022 },
    highlight: { x: sx(0.44), y: sy(0.56), r: s * 0.07 },
    legs: [
      [{ x: sx(0.38), y: sy(0.49) }, { x: sx(0.22), y: sy(0.38) }, { x: sx(0.12), y: sy(0.24) }],
      [{ x: sx(0.36), y: sy(0.53) }, { x: sx(0.2), y: sy(0.5) }, { x: sx(0.08), y: sy(0.42) }],
      [{ x: sx(0.36), y: sy(0.59) }, { x: sx(0.2), y: sy(0.62) }, { x: sx(0.08), y: sy(0.7) }],
      [{ x: sx(0.4), y: sy(0.65) }, { x: sx(0.26), y: sy(0.76) }, { x: sx(0.16), y: sy(0.86) }],
      [{ x: sx(0.62), y: sy(0.49) }, { x: sx(0.78), y: sy(0.38) }, { x: sx(0.88), y: sy(0.24) }],
      [{ x: sx(0.64), y: sy(0.53) }, { x: sx(0.8), y: sy(0.5) }, { x: sx(0.92), y: sy(0.42) }],
      [{ x: sx(0.64), y: sy(0.59) }, { x: sx(0.8), y: sy(0.62) }, { x: sx(0.92), y: sy(0.7) }],
      [{ x: sx(0.6), y: sy(0.65) }, { x: sx(0.74), y: sy(0.76) }, { x: sx(0.84), y: sy(0.86) }],
    ],
  };
}

function drawSpiderIcon(size) {
  const canvas = createCanvas(size);
  const p = spiderPoints(size);

  const legColor = { r: 69, g: 40, b: 19, a: 255 };
  const bodyColor = { r: 57, g: 33, b: 16, a: 255 };
  const width = Math.max(1.5, size * 0.05);

  for (const leg of p.legs) {
    drawPolyline(canvas, leg, width, legColor);
  }

  drawCircle(canvas, p.abdomen.x, p.abdomen.y, p.abdomen.r, bodyColor);
  drawCircle(canvas, p.head.x, p.head.y, p.head.r, bodyColor);
  drawCircle(canvas, p.highlight.x, p.highlight.y, p.highlight.r, { r: 255, g: 203, b: 156, a: 80 });
  drawCircle(canvas, p.eyeL.x, p.eyeL.y, p.eyeL.r, { r: 255, g: 255, b: 255, a: 255 });
  drawCircle(canvas, p.eyeR.x, p.eyeR.y, p.eyeR.r, { r: 255, g: 255, b: 255, a: 255 });
  drawCircle(canvas, p.pupilL.x, p.pupilL.y, p.pupilL.r, { r: 45, g: 28, b: 12, a: 255 });
  drawCircle(canvas, p.pupilR.x, p.pupilR.y, p.pupilR.r, { r: 45, g: 28, b: 12, a: 255 });
  drawCircle(canvas, p.cheekL.x, p.cheekL.y, p.cheekL.r, { r: 255, g: 147, b: 150, a: 155 });
  drawCircle(canvas, p.cheekR.x, p.cheekR.y, p.cheekR.r, { r: 255, g: 147, b: 150, a: 155 });

  drawPolyline(
    canvas,
    [
      { x: size * 0.46, y: size * 0.5 },
      { x: size * 0.5, y: size * 0.52 },
      { x: size * 0.54, y: size * 0.5 },
    ],
    Math.max(1.2, size * 0.018),
    { r: 252, g: 214, b: 174, a: 220 }
  );

  return canvas;
}

function crcTable() {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
}

const CRC_TABLE = crcTable();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  const crc = crc32(Buffer.concat([typeBuf, data]));
  crcBuf.writeUInt32BE(crc, 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(canvas) {
  const { size, data } = canvas;
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y += 1) {
    const rowOffset = y * (stride + 1);
    raw[rowOffset] = 0;
    data.copy(raw, rowOffset + 1, y * stride, y * stride + stride);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const size of sizes) {
  const icon = drawSpiderIcon(size);
  const png = encodePng(icon);
  const filePath = path.join(outputDir, `spider-${size}.png`);
  fs.writeFileSync(filePath, png);
}

console.log(`Generated transparent spider icons in ${outputDir}`);
