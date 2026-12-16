// Minimal store-only ZIP writer.
const T = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b) => { let c = ~0; for (const x of b) c = T[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
export function zip(files) {
  const out = [], dir = [], now = new Date(), tm = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1, dt = (now.getFullYear() - 1980) << 9 | (now.getMonth() + 1) << 5 | now.getDate(); let off = 0, ds = 0, n = 0;
  const rec = (a) => { const b = new Uint8Array(a.reduce((s, [z]) => s + z, 0)), v = new DataView(b.buffer); let p = 0; for (const [z, x] of a) { z === 2 ? v.setUint16(p, x, true) : v.setUint32(p, x, true); p += z; } return b; };
  for (const [name, text] of Object.entries(files)) { const N = new TextEncoder().encode(name), D = new TextEncoder().encode(text), c = crc(D), com = [[2, 20], [2, 0x800], [2, 0], [2, tm], [2, dt], [4, c], [4, D.length], [4, D.length], [2, N.length], [2, 0]];
    out.push(rec([[4, 0x04034b50], ...com]), N, D); const h = rec([[4, 0x02014b50], [2, 20], ...com, [2, 0], [2, 0], [2, 0], [4, 0], [4, off]]); dir.push(h, N); off += 30 + N.length + D.length; ds += h.length + N.length; n++; }
  return new Blob([...out, ...dir, rec([[4, 0x06054b50], [2, 0], [2, 0], [2, n], [2, n], [4, ds], [4, off], [2, 0]])], { type: 'application/zip' });
}
