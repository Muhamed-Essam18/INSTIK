// Hand-built tiny picture headers for tests: only the bytes the size reader looks at.

export function png(width: number, height: number, pad = 0): Uint8Array {
  const b = new Uint8Array(33 + pad);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const v = new DataView(b.buffer);
  v.setUint32(16, width);
  v.setUint32(20, height);
  return b;
}

export function jpeg(width: number, height: number, pad = 0): Uint8Array {
  // SOI, an APP0 segment to be skipped, then SOF0.
  const b = new Uint8Array(2 + 2 + 16 + 2 + 2 + 6 + pad);
  b.set([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  const o = 2 + 2 + 16;
  b.set([0xff, 0xc0, 0x00, 0x11, 0x08, height >> 8, height & 255, width >> 8, width & 255], o);
  return b;
}

const ascii = (s: string) => Array.from(s).map((c) => c.charCodeAt(0));

export function webpLossy(width: number, height: number): Uint8Array {
  const b = new Uint8Array(40);
  b.set([...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WEBP"), ...ascii("VP8 "), 0, 0, 0, 0, 0, 0, 0, 0x9d, 0x01, 0x2a]);
  b[26] = width & 255;
  b[27] = width >> 8;
  b[28] = height & 255;
  b[29] = height >> 8;
  return b;
}

export function webpLossless(width: number, height: number): Uint8Array {
  const b = new Uint8Array(40);
  b.set([...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WEBP"), ...ascii("VP8L"), 0, 0, 0, 0, 0x2f]);
  const bits = ((width - 1) | ((height - 1) << 14)) >>> 0;
  b[21] = bits & 255;
  b[22] = (bits >>> 8) & 255;
  b[23] = (bits >>> 16) & 255;
  b[24] = (bits >>> 24) & 255;
  return b;
}

export function webpExtended(width: number, height: number): Uint8Array {
  const b = new Uint8Array(40);
  b.set([...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WEBP"), ...ascii("VP8X"), 10, 0, 0, 0, 0, 0, 0, 0]);
  const w = width - 1;
  const h = height - 1;
  b.set([w & 255, (w >> 8) & 255, (w >> 16) & 255, h & 255, (h >> 8) & 255, (h >> 16) & 255], 24);
  return b;
}
