import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

// Generates a crisp 256x256 RGBA PNG icon for SONORA without external image libraries
const size = 256;
const raw = Buffer.alloc((size * 4 + 1) * size);

const cx = size / 2;
const cy = size / 2;
const outerRadius = 112;
const innerRadius = 92;

for (let y = 0; y < size; y++) {
  const rowStart = y * (size * 4 + 1);
  raw[rowStart] = 0; // filter type 0
  for (let x = 0; x < size; x++) {
    const px = rowStart + 1 + x * 4;
    const dx = x - cx;
    const dy = y - cy;
    const dist = Math.sqrt(dx * dx + dy * dy);

    // Background circle (#121212)
    if (dist > outerRadius + 2) {
      raw[px] = 0;
      raw[px + 1] = 0;
      raw[px + 2] = 0;
      raw[px + 3] = 0;
      continue;
    }

    // Green accent ring (#1db954)
    if (dist >= innerRadius && dist <= outerRadius) {
      raw[px] = 29;
      raw[px + 1] = 185;
      raw[px + 2] = 84;
      raw[px + 3] = 255;
      continue;
    }

    // Soundwave bars inside (#1db954)
    const barOffsets = [-42, -14, 14, 42];
    const barHeights = [28, 52, 64, 36];
    let inBar = false;
    for (let i = 0; i < barOffsets.length; i++) {
      if (Math.abs(dx - barOffsets[i]) <= 8 && Math.abs(dy) <= barHeights[i]) {
        inBar = true;
        break;
      }
    }

    if (inBar) {
      raw[px] = 29;
      raw[px + 1] = 185;
      raw[px + 2] = 84;
      raw[px + 3] = 255;
    } else {
      raw[px] = 18;
      raw[px + 1] = 18;
      raw[px + 2] = 18;
      raw[px + 3] = 255;
    }
  }
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(size, 0);
ihdr.writeUInt32BE(size, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // RGBA
ihdr[10] = 0;
ihdr[11] = 0;
ihdr[12] = 0;

const idat = zlib.deflateSync(raw);
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', ihdr),
  chunk('IDAT', idat),
  chunk('IEND', Buffer.alloc(0)),
]);

fs.mkdirSync(path.resolve('build'), { recursive: true });
fs.writeFileSync(path.resolve('build/icon.png'), png);
console.log('Generated build/icon.png (256x256)');
