import fs from "fs"; import path from "path"; import zlib from "zlib";
const dir = process.argv[2]; const entries = process.argv.slice(3);
const files = fs.readdirSync(dir);
const find = (p) => files.find(f => f.startsWith(p + "-") && f.endsWith(".js"));
const seen = new Map();
const walk = (f) => { if (seen.has(f)) return; const src = fs.readFileSync(path.join(dir,f)); seen.set(f, [src.length, zlib.gzipSync(src).length]);
  const s = src.toString(); // static imports only
  for (const mm of s.matchAll(/(?:^|[;}\n])\s*import\s*(?:[^"(]*?from\s*)?"\.\/([^"]+\.js)"/g)) walk(mm[1]); };
for (const e of entries) { const f = find(e) || e; walk(f); }
let raw=0,gz=0; for (const [r,g] of seen.values()) { raw+=r; gz+=g; }
console.log(`${entries.join("+")}: ${seen.size} files, ${(raw/1024).toFixed(0)} KB raw, ${(gz/1024).toFixed(0)} KB gzip`);
if (process.env.V) [...seen].sort((a,b)=>b[1][0]-a[1][0]).slice(0,15).forEach(([f,[r]])=>console.log("  ",(r/1024).toFixed(0).padStart(5),"KB",f));
