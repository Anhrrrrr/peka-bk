import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { localDate, localTime } from "../src/lib/dates.js";

/** Harapan dihitung dari komponen LOKAL dari Date itu sendiri, sehingga test tetap sahih di zona waktu mana pun. */
function expectedLocal(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

const offsetMinutes = new Date().getTimezoneOffset(); // WITA = -480

test("localDate mengikuti tanggal lokal, bukan UTC", () => {
  // 5 Okt 2026 pukul 07:00 WITA — di UTC masih 4 Okt 2026.
  const pagi = new Date("2026-10-05T07:00:00+08:00");
  assert.equal(localDate(pagi), expectedLocal(pagi));
  assert.equal(localDate(pagi), "2026-10-05");
});

test("localDate tetap benar saat tanggal UTC sudah berganti tetapi lokal belum", () => {
  const cases = [
    "2026-10-05T00:30:00+08:00", // UTC 4 Okt 16:30
    "2026-11-01T00:30:00+08:00", // pergantian bulan
    "2027-01-01T00:30:00+08:00", // pergantian tahun
    "2026-03-01T05:15:00+08:00",
  ];
  for (const iso of cases) {
    const date = new Date(iso);
    assert.equal(localDate(date), expectedLocal(date), `gagal untuk ${iso}`);
  }
});

test("localDate berbeda dari toISOString di zona waktu non-UTC (pukul 00:00-07:59 WITA)", () => {
  if (offsetMinutes === 0) return; // di UTC keduanya memang sama — tidak ada yang bisa diuji
  const dini = new Date("2026-10-05T06:00:00+08:00");
  const utc = dini.toISOString().slice(0, 10);
  // Inilah bug yang pernah terjadi: nilai UTC tertinggal satu hari.
  assert.notEqual(localDate(dini), utc);
});

test("localDate menerima tanggal spesifik dan default ke hari ini", () => {
  const khusus = new Date("2026-07-17T23:59:00+08:00");
  assert.equal(localDate(khusus), "2026-07-17");
  assert.equal(localDate(), expectedLocal(new Date()));
});

test("localTime memformat jam lokal sebagai HH:MM", () => {
  const t = new Date("2026-10-05T07:05:00+08:00");
  assert.equal(localTime(t), "07:05");
  assert.match(localTime(), /^\d{2}:\d{2}$/);
});

test("tidak ada modul src/ yang memakai toISOString untuk tanggal data", () => {
  const pelanggar = [];
  /** Buang komentar agar dokumentasi anti-pola tidak ikut terhitung sebagai pelanggaran. */
  const tanpaKomentar = (isi) => isi.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
  const telusuri = (dir) => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) {
        telusuri(full);
        continue;
      }
      if (!/\.(js|jsx)$/.test(entry)) continue;
      const isi = tanpaKomentar(readFileSync(full, "utf8"));
      if (/toISOString\(\)\s*\.\s*slice\(0,\s*10\)/.test(isi)) pelanggar.push(full);
    }
  };
  telusuri(new URL("../src", import.meta.url).pathname);
  assert.deepEqual(pelanggar, [], `Tanggal data harus memakai localDate() dari src/lib/dates.js, ditemukan di: ${pelanggar.join(", ")}`);
});
