/* ===== Utilitas ===== */
const $ = (id) => document.getElementById(id);
const fmt = (x, d = 2) =>
  x.toLocaleString("id-ID", { minimumFractionDigits: d, maximumFractionDigits: d });
const int = (x) => x.toLocaleString("id-ID");

/* ===== State dataset ===== */
let FULL = new Float64Array(0); // data terurut
let datasetName = "";
let SIZES = [];
let cache = {};
let results = {};
let method = "it";

/* Data contoh sintetis (dipakai bila belum ada CSV) */
function makeDemo(n) {
  let s = 20260101;
  const rnd = () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const a = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const g = Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(6.2832 * rnd());
    a[i] = Math.min(25691.16, Math.round(Math.exp(3.3 + 1.6 * g) * 100) / 100);
  }
  return a;
}

/* Terapkan dataset baru: urutkan, set ukuran, reset hasil */
function setData(arr, name) {
  arr.sort(); // Float64Array.sort() = numerik naik
  FULL = arr;
  datasetName = name;
  cache = {};
  results = {};
  const n = arr.length;
  SIZES = [1000, 5000, 10000, 50000, 100000].filter((x) => x < n);
  SIZES.push(n);
  $("size").innerHTML = SIZES.map(
    (x, i) =>
      `<option value="${x}"${i === Math.min(2, SIZES.length - 1) ? " selected" : ""}>${int(x)} data</option>`,
  ).join("");
  $("statN").textContent = int(n);
  $("statName").textContent = name;
  render();
  sample();
}

/* Ambil n elemen merata dari data terurut (tetap terurut) */
function data(n) {
  if (cache[n]) return cache[n];
  const a = new Float64Array(n);
  for (let i = 0; i < n; i++) a[i] = FULL[Math.floor((i * FULL.length) / n)];
  return (cache[n] = a);
}

/* ===== Parsing CSV (streaming, aman untuk file besar) ===== */
async function parseCSV(file, colName) {
  const reader = file.stream().getReader();
  const dec = new TextDecoder();
  let buf = new Float64Array(1 << 16);
  let count = 0;
  let skipped = 0;
  let col = -1;
  let delim = ",";
  let header = true;
  let rest = "";

  const split = (line) => line.replace(/"/g, "").split(delim);

  function handle(line) {
    if (!line.trim()) return;
    if (header) {
      header = false;
      delim = line.split(";").length > line.split(",").length ? ";" : ",";
      const names = split(line).map((h) => h.trim().toLowerCase());
      col = names.indexOf(colName.trim().toLowerCase());
      if (col < 0) throw new Error(`Kolom "${colName}" tidak ditemukan di header CSV.`);
      return;
    }
    const v = parseFloat(split(line)[col]);
    if (!isFinite(v)) {
      skipped++;
      return;
    }
    if (count === buf.length) {
      const nb = new Float64Array(buf.length * 2);
      nb.set(buf);
      buf = nb;
    }
    buf[count++] = v;
  }

  for (;;) {
    const { done, value } = await reader.read();
    rest += dec.decode(value || new Uint8Array(), { stream: !done });
    const lines = rest.split(/\r?\n/);
    rest = done ? "" : lines.pop();
    lines.forEach(handle);
    if (done) break;
  }
  if (rest) handle(rest);
  if (count === 0) throw new Error("Tidak ada data numerik yang terbaca.");
  return { arr: buf.slice(0, count), skipped };
}

function status(msg, err) {
  $("status").textContent = msg;
  $("status").className = "status" + (err ? " err" : "");
}

$("load").onclick = async () => {
  const f = $("file").files[0];
  if (!f) return status("Pilih file CSV terlebih dahulu.", true);
  status("Membaca file…");
  try {
    const { arr, skipped } = await parseCSV(f, $("col").value);
    setData(arr, f.name);
    status(
      `Berhasil memuat ${int(arr.length)} transaksi dari kolom "${$("col").value}"` +
        (skipped ? ` (${int(skipped)} baris tidak valid dilewati)` : "") +
        ".",
    );
  } catch (e) {
    status(e.message, true);
  }
};

function useDemo() {
  setData(makeDemo(284807), "Data contoh (sintetis)");
  status("Memakai data contoh sintetis. Unggah CSV untuk memakai data sendiri.");
}
$("demo").onclick = useDemo;

/* ===== Binary search ===== */
let cnt = 0;

function bsIter(a, t) {
  let lo = 0;
  let hi = a.length - 1;
  cnt = 0;
  while (lo <= hi) {
    cnt++;
    const m = (lo + hi) >> 1;
    if (a[m] === t) return m;
    if (a[m] < t) lo = m + 1;
    else hi = m - 1;
  }
  return -1;
}

function bsRec(a, t, lo, hi) {
  if (lo > hi) return -1;
  cnt++;
  const m = (lo + hi) >> 1;
  if (a[m] === t) return m;
  return a[m] < t ? bsRec(a, t, m + 1, hi) : bsRec(a, t, lo, m - 1);
}

function run(m, a, t) {
  cnt = 0;
  return m === "it" ? bsIter(a, t) : bsRec(a, t, 0, a.length - 1);
}

function lowerBound(a, t) {
  let lo = 0;
  let hi = a.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (a[m] < t) lo = m + 1;
    else hi = m;
  }
  return lo;
}

/* ===== Simulasi pencarian ===== */
$("seg").onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  method = b.dataset.m;
  [...$("seg").children].forEach((x) => x.classList.toggle("on", x === b));
  $("rLabel").textContent = method === "it" ? "Jumlah Iterasi" : "Kedalaman Rekursi";
};

function search() {
  const a = data(+$("size").value);
  const t = parseFloat(($("target").value || "").replace(",", "."));
  if (isNaN(t)) {
    $("badge").className = "badge no";
    $("badge").textContent = "Masukkan nominal valid";
    return;
  }
  const idx = run(method, a, t);
  const c = cnt;
  const R = 2000;
  const t0 = performance.now();
  for (let i = 0; i < R; i++) run(method, a, t);
  const ms = (performance.now() - t0) / R;
  const ok = idx >= 0;

  $("badge").className = "badge" + (ok ? "" : " no");
  $("badge").textContent = ok ? "✔ Transaksi ditemukan" : "✖ Transaksi tidak ditemukan";
  $("rN").textContent = ok ? fmt(t) : "–";
  $("rI").textContent = ok ? int(idx) : "–";
  $("rC").textContent = c;
  $("rT").textContent = fmt(ms, 4) + " ms";

  const center = ok ? idx : Math.min(lowerBound(a, t), a.length - 1);
  const st = Math.max(0, Math.min(center - 6, a.length - 10));
  $("chips").innerHTML = "";
  for (let i = st; i < Math.min(st + 10, a.length); i++) {
    const d = document.createElement("div");
    d.className = "chip" + (ok && i === idx ? " hit" : "");
    d.innerHTML = fmt(a[i]) + "<small>idx " + int(i) + "</small>";
    $("chips").appendChild(d);
  }
}

function sample() {
  const a = data(+$("size").value);
  $("target").value = a[Math.floor(a.length * (0.3 + 0.2 * Math.random()))];
  search();
}

$("go").onclick = search;
$("target").onkeydown = (e) => e.key === "Enter" && search();
$("size").onchange = sample;
$("sample").onclick = sample;

/* ===== Uji performa ===== */
function bench() {
  $("bench").disabled = true;
  results = {};
  const R = 20000;
  SIZES.forEach((n) => {
    const a = data(n);
    const T = new Float64Array(1000);
    for (let i = 0; i < 1000; i++) T[i] = a[Math.floor(Math.random() * n)];
    const res = {};
    ["it", "re"].forEach((m) => {
      for (let i = 0; i < 2000; i++) run(m, a, T[i % 1000]); // pemanasan
      const t0 = performance.now();
      let x = 0;
      for (let i = 0; i < R; i++) x += run(m, a, T[i % 1000]);
      res[m] = (performance.now() - t0) / R;
      if (x < 0) console.log(x);
    });
    results[n] = res;
  });
  render();
  $("bench").disabled = false;
}

function render() {
  $("tb").innerHTML = SIZES.map((n) => {
    const r = results[n];
    return `<tr><td>${int(n)}</td><td>${r ? fmt(r.it, 4) : "–"}</td><td>${r ? fmt(r.re, 4) : "–"}</td></tr>`;
  }).join("");

  const W = 640,
    H = 300,
    L = 64,
    B = 50,
    Tp = 14,
    Rr = 24;
  const pts = SIZES.filter((n) => results[n]);
  const maxV = pts.length
    ? Math.max(...pts.map((n) => Math.max(results[n].it, results[n].re))) * 1.15
    : 1;
  const span = Math.max(SIZES.length - 1, 1);
  const x = (i) => L + (i * (W - L - Rr)) / span;
  const y = (v) => H - B - (v / maxV) * (H - B - Tp);

  let svg = '<g font-size="12" fill="currentColor">';
  for (let k = 0; k <= 4; k++) {
    const v = (maxV * k) / 4;
    svg += `<line x1="${L}" x2="${W - Rr}" y1="${y(v)}" y2="${y(v)}" stroke="#8a9bbd" stroke-opacity=".25"/>`;
    svg += `<text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${fmt(v, 4)}</text>`;
  }
  SIZES.forEach((n, i) => {
    svg += `<text x="${x(i)}" y="${H - B + 18}" text-anchor="middle">${int(n)}</text>`;
  });
  svg += `<text x="${(W + L) / 2}" y="${H - 8}" text-anchor="middle" font-weight="600">Ukuran input (n)</text>`;
  svg += `<text transform="translate(16 ${(H - B) / 2}) rotate(-90)" text-anchor="middle" font-weight="600">Running time (ms)</text></g>`;

  [
    ["it", "#0b57d0"],
    ["re", "#14b8a6"],
  ].forEach(([k, c]) => {
    const p = SIZES.map((n, i) => (results[n] ? [x(i), y(results[n][k])] : null)).filter(Boolean);
    if (!p.length) return;
    svg += `<polyline fill="none" stroke="${c}" stroke-width="3" points="${p.map((q) => q.join(",")).join(" ")}"/>`;
    svg += p.map((q) => `<circle cx="${q[0]}" cy="${q[1]}" r="5" fill="${c}"/>`).join("");
  });
  if (!pts.length) {
    svg += `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" fill="currentColor" opacity=".6">Klik "Jalankan Uji Performa"</text>`;
  }
  $("chart").innerHTML = svg;
}

$("bench").onclick = bench;

/* ===== Mulai ===== */
useDemo();
setTimeout(bench, 50);