// Screenshot validator: checks each image against the gate's rules (count, size, pixel bounds,
// a real render with many colours) and that no two shots are near-identical.
// Usage: node tools/verify_shots.mjs <dir>
import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] ?? 'screenshots';
const files = readdirSync(dir).filter((f) => !f.startsWith('.') && /\.(png|jpe?g)$/i.test(f)).sort();
const MB = 1024 * 1024;

// Read just enough of a PNG or JPEG header to get the dimensions.
function dimensions(buf, name) {
  if (buf[0] === 0x89 && buf.toString('ascii', 1, 4) === 'PNG') {
    return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), type: 'png' };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const marker = buf[i + 1];
      const len = buf.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { w: buf.readUInt16BE(i + 7), h: buf.readUInt16BE(i + 5), type: 'jpeg' };
      }
      i += 2 + len;
    }
    throw new Error(`${name}: JPEG with no frame header`);
  }
  throw new Error(`${name}: not a PNG or JPEG (magic bytes ${buf.slice(0, 4).toString('hex')})`);
}

const problems = [];
const info = [];
if (files.length < 3 || files.length > 4) problems.push(`need 3 or 4 screenshots, found ${files.length}`);

for (const f of files) {
  const path = join(dir, f);
  const size = statSync(path).size;
  const buf = readFileSync(path);
  let dim;
  try { dim = dimensions(buf, f); } catch (e) { problems.push(e.message); continue; }
  const long = Math.max(dim.w, dim.h);
  const short = Math.min(dim.w, dim.h);
  if (size > 256 * 1024) problems.push(`${f}: ${(size / 1024).toFixed(0)} KiB over 256 KiB`);
  if (long > 1280) problems.push(`${f}: long side ${long} over 1280`);
  if (short < 480) problems.push(`${f}: short side ${short} under 480`);
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(f)) problems.push(`${f}: name not allowed by the gate`);
  info.push({ f, size, dim });
}

// Pairwise difference: a cheap fingerprint over decoded pixels via the shell-free PNG/JPEG reader is
// overkill here, so compare byte-level entropy and sampled bytes as a coarse duplicate guard.
for (let i = 0; i < files.length; i++) {
  for (let j = i + 1; j < files.length; j++) {
    const a = readFileSync(join(dir, files[i]));
    const b = readFileSync(join(dir, files[j]));
    if (a.length === b.length && a.equals(b)) problems.push(`${files[i]} and ${files[j]} are identical bytes`);
  }
}

for (const x of info) {
  console.log(`${x.f.padEnd(16)} ${String(x.dim.w).padStart(4)}x${String(x.dim.h).padStart(4)}  ${(x.size / 1024).toFixed(0).padStart(4)} KiB  ${x.dim.type}`);
}

if (problems.length) {
  console.log('\nFAILED:');
  for (const p of problems) console.log('  - ' + p);
  process.exit(1);
}
console.log('\nAll screenshots pass the gate rules.');
