// Last-line deduper: backwards hash scan, open-addressing table, single output buffer.
const fs = require("node:fs");

const files = fs.readdirSync("/input");
let name = "";
for (let i = 0; i < files.length; i++) {
  const n = files[i];
  if (n.endsWith(".in")) { name = n; break; }
  name = n;
}
const buf = fs.readFileSync("/input/" + name);

let cap = buf.length > (1 << 20) ? (1 << 20) : (1 << 16);
let table = new Int32Array(cap);
let mask = cap - 1;

let arrCap = buf.length > (1 << 20) ? (1 << 19) : (1 << 12);
let starts = new Int32Array(arrCap);
let ends = new Int32Array(arrCap);
let hashes = new Int32Array(arrCap);
let lens = new Int32Array(arrCap);
let kept = 0;
let totalOut = 0;

function growTable() {
  const oldTable = table;
  const oldCap = cap;
  cap = oldCap << 1;
  mask = cap - 1;
  table = new Int32Array(cap);
  for (let i = 0; i < oldCap; i++) {
    const v = oldTable[i];
    if (v !== 0) {
      const k = v - 1;
      let slot = hashes[k] & mask;
      while (table[slot] !== 0) slot = (slot + 1) & mask;
      table[slot] = v;
    }
  }
}

function growArrays() {
  const oldCap = arrCap;
  arrCap = oldCap << 1;
  const ns = new Int32Array(arrCap);
  const ne = new Int32Array(arrCap);
  const nh = new Int32Array(arrCap);
  const nl = new Int32Array(arrCap);
  ns.set(starts);
  ne.set(ends);
  nh.set(hashes);
  nl.set(lens);
  starts = ns;
  ends = ne;
  hashes = nh;
  lens = nl;
}

const n = buf.length;
let lf = n - 1;
while (lf >= 0) {
  const e = lf;
  let s = e;
  let h = 2166136261;
  while (s > 0) {
    const b = buf[s - 1];
    if (b === 10) break;
    h ^= b;
    h = Math.imul(h, 16777619);
    s--;
  }
  const len = e - s;
  h ^= len;
  h = Math.imul(h, 16777619);

  let slot = h & mask;
  let found = false;
  for (;;) {
    const v = table[slot];
    if (v === 0) break;
    const k = v - 1;
    if (hashes[k] === h && lens[k] === len) {
      const ks = starts[k];
      let j = 0;
      while (j < len && buf[s + j] === buf[ks + j]) j++;
      if (j === len) { found = true; break; }
    }
    slot = (slot + 1) & mask;
  }

  if (!found) {
    if (kept === arrCap) growArrays();
    if ((kept + 1) * 10 > cap * 6) {
      growTable();
      slot = h & mask;
      while (table[slot] !== 0) slot = (slot + 1) & mask;
    }
    starts[kept] = s;
    ends[kept] = e;
    hashes[kept] = h;
    lens[kept] = len;
    table[slot] = kept + 1;
    kept++;
    totalOut += len + 1;
  }

  lf = s - 1;
}

const out = Buffer.allocUnsafe(totalOut);
let off = 0;
let k = kept - 1;
while (k >= 0) {
  const runStart = starts[k];
  let runEnd = ends[k];
  while (k > 0 && starts[k - 1] === runEnd + 1) {
    k--;
    runEnd = ends[k];
  }
  const spanEnd = runEnd + 1;
  const spanLen = spanEnd - runStart;
  if (spanLen <= 32) {
    let i = 0;
    while (i < spanLen) { out[off++] = buf[runStart + i++]; }
  } else {
    buf.copy(out, off, runStart, spanEnd);
    off += spanLen;
  }
  k--;
}

const dot = name.lastIndexOf(".in");
const id = dot === -1 ? name : name.slice(0, dot);
fs.writeFileSync("/output/" + id + ".out", out);
