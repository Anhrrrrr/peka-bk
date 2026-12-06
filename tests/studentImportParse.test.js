import test from "node:test";
import assert from "node:assert/strict";
import {
  buildMatchIndex,
  digitsOnly,
  matchExistingId,
  matchImportRows,
  normKelas,
  normNama,
  parseStudentSheets,
  planImport,
} from "../src/lib/studentImportParse.js";

/** Susun sheet tiruan dengan format Daftar Hadir sekolah contoh (kop + header bertingkat) */
function sheetAbsensi(kelas, siswa, namaKop = kelas) {
  const data = [
    ["PEMERINTAH PROVINSI SULAWESI SELATAN"],
    ["DINAS PENDIDKAN"],
    ["SMK CONTOH"],
    ["Alamat : Jalan Contoh"],
    ["Telp. : 000"],
    ["E-Mail : sekolah@example.com"],
    [],
    ["DAFTAR HADIR BELAJAR PESERTA DIDIK"],
    ["SEMESTER GANJIL TAHUN PELAJARAN 2026/2027"],
    [`TINGKAT/KELAS : ${namaKop}`],
    [],
    ["Hari/Tanggal :                                      2026"],
    ["NOMOR", "", "NAMA SISWA", "JK", "JAM PELAJARAN KE….."],
    ["URT", "NIS", "", "", ""],
    ["", "", "", "", "1", "2", "3"],
  ];
  siswa.forEach((s, i) => data.push([String(i + 1), s.nis, s.nama, s.jk, "", "", ""]));
  data.push(["ALPHA", "", "", ""]);
  data.push(["IZIN", "", "", ""]);
  data.push(["SAKIT", "", "", ""]);
  data.push(["PARAF", "", "", ""]);
  return { sheet: kelas, data };
}

test("parseStudentSheets membaca banyak sheet sekaligus dan melewati kop surat", () => {
  const sheets = [
    sheetAbsensi("X DPIB ", [
      { nis: "90.141.001", nama: "SISWA UJI A", jk: "L" },
      { nis: "90.141.002", nama: "SISWA UJI B", jk: "P" },
    ], "X DPIB"),
    sheetAbsensi("X T.E. 1", [
      { nis: "90.253.001", nama: "SISWA UJI C", jk: "L" },
      { nis: "90.253.002", nama: "SISWA UJI D", jk: "P" },
    ], "X TEKNIK ELEKTRONIKA 1"),
  ];

  const hasil = parseStudentSheets(sheets);
  assert.equal(hasil.length, 4);
  assert.deepEqual(
    hasil.map((r) => [r.nama, r.nisn, r.kelas, r.jenisKelamin]),
    [
      ["SISWA UJI A", "90141001", "X DPIB", "L"],
      ["SISWA UJI B", "90141002", "X DPIB", "P"],
      ["SISWA UJI C", "90253001", "X TEKNIK ELEKTRONIKA 1", "L"],
      ["SISWA UJI D", "90253002", "X TEKNIK ELEKTRONIKA 1", "P"],
    ]
  );
});

test("parseStudentSheets tidak memasukkan baris rekap absensi sebagai siswa", () => {
  const hasil = parseStudentSheets([sheetAbsensi("X TPL", [{ nis: "90.310.001", nama: "SISWA UJI E", jk: "L" }])]);
  assert.equal(hasil.length, 1);
  assert.equal(hasil[0].nama, "SISWA UJI E");
  ["ALPHA", "IZIN", "SAKIT", "PARAF", "DAFTAR HADIR BELAJAR PESERTA DIDIK"].forEach((bukan) => {
    assert.ok(!hasil.some((r) => r.nama.toUpperCase() === bukan), `${bukan} tidak boleh ikut terbaca`);
  });
});

test("parseStudentSheets memakai nama sheet bila kop kelas tidak ada", () => {
  const data = [
    ["DAFTAR SISWA"],
    ["Nama", "NISN", "Kelas", "JK"],
    ["SISWA UJI F", "0081234567", "", "P"],
  ];
  const hasil = parseStudentSheets([{ sheet: "XI TKJ 1", data }]);
  assert.equal(hasil.length, 1);
  assert.equal(hasil[0].kelas, "XI TKJ 1");
  assert.equal(hasil[0].jenisKelamin, "P");
});

test("parseStudentSheets mendukung file sederhana berheader di baris pertama", () => {
  const hasil = parseStudentSheets([
    ["Nama", "NISN", "Kelas", "JK"],
    ["andi", "0081234567", "X TKJ 1", "L"],
  ]);
  assert.deepEqual(hasil, [{ nama: "andi", nisn: "0081234567", kelas: "X TKJ 1", jenisKelamin: "L" }]);
});

test("parseStudentSheets mengabaikan sheet kosong dan data tak berbentuk siswa", () => {
  assert.deepEqual(parseStudentSheets([{ sheet: "Sheet1", data: [] }]), []);
  assert.deepEqual(parseStudentSheets([{ sheet: "Sheet2", data: [[], [""]] }]), []);
  const hasil = parseStudentSheets([
    { sheet: "X TPM", data: [["TINGKAT/KELAS : X TPM"], ["NOMOR", "", "NAMA SISWA", "JK"], ["1", "", "", ""]] },
  ]);
  assert.equal(hasil.length, 0);
});

test("normNama, normKelas, dan digitsOnly menormalkan variasi penulisan sekolah", () => {
  assert.equal(normNama("P. CONTOH  TIGA A"), "p contoh tiga a");
  assert.equal(normNama("Q. Siswa Uji CONTOH"), "q siswa uji contoh");
  assert.equal(normKelas("  x   tkj   1 "), "X TKJ 1");
  assert.equal(digitsOnly("90.253.001"), "90253001");
  assert.equal(digitsOnly("92141001"), "92141001");
});

test("buildMatchIndex + matchExistingId mencocokkan lewat nama+kelas, nama saja, lalu NIS", () => {
  const lama = [
    { id: "s1", nama: "SISWA UJI A", kelas: "X DPIB", nisn: "90141001" },
    { id: "s2", nama: "P. CONTOH", kelas: "X TEKNIK OTOMOTIF 2", nisn: "90141002" },
    { id: "s3", nama: "SISWA UJI K", kelas: "XI TKJ 1", nisn: "91141003" },
  ];
  const index = buildMatchIndex(lama);

  // nama+kelas sama
  assert.equal(matchExistingId(index, { nama: "siswa uji a", kelas: "x dpib", nisn: "90141001" }), "s1");
  // nama sama, kelas berubah → tetap orang yang sama
  assert.equal(matchExistingId(index, { nama: "P CONTOH", kelas: "XI TEKNIK ELEKTRONIKA 1", nisn: "999" }), "s2");
  // nama tak dikenal, NIS cocok
  assert.equal(matchExistingId(index, { nama: "NAMA BARU", kelas: "X TPL", nisn: "91.141.003" }), "s3");
  // tidak ada yang cocok
  assert.equal(matchExistingId(index, { nama: "ORANG ASING", kelas: "X TPL", nisn: "12345678" }), null);
});

test("matchExistingId tidak menebak saat ada dua siswa bernama sama", () => {
  const index = buildMatchIndex([
    { id: "a", nama: "SISWA UJI G", kelas: "X DPIB", nisn: "111" },
    { id: "b", nama: "SISWA UJI G", kelas: "XI TITL 1", nisn: "222" },
  ]);
  // kelas cocok → tepat satu dokumen
  assert.equal(matchExistingId(index, { nama: "SISWA UJI G", kelas: "XI TITL 1", nisn: "222" }), "b");
  // nama sama tapi kelas belum dikenal & NIS tak dikenal → ambigu, jangan menebak
  assert.equal(matchExistingId(index, { nama: "SISWA UJI G", kelas: "XII TKJ 2", nisn: "333" }), null);
});

test("planImport meringkas dampak impor tanpa menulis apa pun", () => {
  const lama = [
    { id: "s1", nama: "SISWA UJI A", kelas: "X DPIB", nisn: "90141001" },
    { id: "s2", nama: "SISWA UJI J", kelas: "X DPIB", nisn: "90141002" },
    { id: "s3", nama: "SISWA PINDAH", kelas: "X DPIB", nisn: "90141003" },
  ];
  const masuk = [
    { nama: "SISWA UJI A", kelas: "X DPIB", nisn: "90141001" },
    { nama: "SISWA UJI J", kelas: "X DPIB", nisn: "90141002" },
    { nama: "PENDATANG BARU", kelas: "X DPIB", nisn: "90141099" },
  ];

  assert.deepEqual(planImport(masuk, lama), {
    total: 3,
    diperbarui: 2,
    baru: 1,
    takTersentuh: 1, // s3 tidak disebut di file, tidak boleh dihapus
  });
});

test("pratinjau menolak dua baris yang cocok ke siswa lama yang sama lewat nama dan NIS", () => {
  const lama = [{ id: "s1", nama: "SISWA UJI A", kelas: "X DPIB", nisn: "90141001" }];
  const masuk = [
    { nama: "SISWA UJI A", kelas: "X DPIB", nisn: "90141001" },
    { nama: "NAMA BERBEDA", kelas: "X DPIB", nisn: "90.141.001" },
  ];

  assert.throws(() => planImport(masuk, lama), (error) => {
    assert.equal(error.code, "duplicate-import-row");
    assert.match(error.message, /baris data ke-1 \(SISWA UJI A, NIS\/NISN 90141001\)/);
    assert.match(error.message, /baris data ke-2 \(NAMA BERBEDA, NIS\/NISN 90\.141\.001\)/);
    return true;
  });
});

test("validasi seluruh file menemukan duplikat siswa lama melewati batas batch 400 baris", () => {
  const index = buildMatchIndex([{ id: "s1", nama: "SISWA UJI A", kelas: "X DPIB", nisn: "90141001" }]);
  const masuk = [
    { nama: "SISWA UJI A", kelas: "X DPIB", nisn: "90141001" },
    ...Array.from({ length: 399 }, (_, i) => ({ nama: `SISWA BARU ${i}`, kelas: "X DPIB", nisn: `${30000000 + i}` })),
    { nama: "SISWA UJI A", kelas: "X DPIB", nisn: "90141001" },
  ];

  assert.throws(() => matchImportRows(masuk, index), (error) => {
    assert.equal(error.code, "duplicate-import-row");
    assert.match(error.message, /baris data ke-1/);
    assert.match(error.message, /baris data ke-401/);
    return true;
  });
});

test("nama sama pada kelas berbeda boleh cocok ke dua siswa lama berbeda", () => {
  const lama = [
    { id: "s1", nama: "SISWA UJI G", kelas: "X DPIB", nisn: "111" },
    { id: "s2", nama: "SISWA UJI G", kelas: "XI TITL 1", nisn: "222" },
  ];
  const masuk = [
    { nama: "SISWA UJI G", kelas: "X DPIB", nisn: "111" },
    { nama: "SISWA UJI G", kelas: "XI TITL 1", nisn: "222" },
  ];

  assert.deepEqual(matchImportRows(masuk, buildMatchIndex(lama)), ["s1", "s2"]);
  assert.equal(planImport(masuk, lama).diperbarui, 2);
});

test("pratinjau menolak dua siswa baru dengan NIS sama meski nama berbeda", () => {
  const masuk = [
    { nama: "SISWA UJI H", kelas: "X DPIB", nisn: "90.141.001" },
    { nama: "SISWA UJI I", kelas: "X TITL 1", nisn: "90141001" },
  ];

  assert.throws(() => planImport(masuk, []), (error) => {
    assert.equal(error.code, "duplicate-import-row");
    assert.match(error.message, /baris data ke-1 \(SISWA UJI H, NIS\/NISN 90\.141\.001\)/);
    assert.match(error.message, /baris data ke-2 \(SISWA UJI I, NIS\/NISN 90141001\)/);
    assert.match(error.message, /memakai NIS\/NISN yang sama/);
    return true;
  });
});

test("siswa baru tanpa NIS tidak boleh berulang dengan nama dan kelas ternormalisasi sama", () => {
  const masuk = [
    { nama: "P. CONTOH", kelas: "X DPIB", nisn: "" },
    { nama: "p contoh", kelas: " x   dpib ", nisn: "" },
  ];

  assert.throws(() => planImport(masuk, []), (error) => {
    assert.equal(error.code, "duplicate-import-row");
    assert.match(error.message, /baris data ke-1/);
    assert.match(error.message, /baris data ke-2/);
    assert.match(error.message, /nama dan kelas yang sama/);
    return true;
  });
});

test("siswa baru bernama sama tetap dibedakan oleh NIS dan kelas bila keduanya lengkap", () => {
  const masuk = [
    { nama: "SISWA UJI G", kelas: "X DPIB", nisn: "111" },
    { nama: "SISWA UJI G", kelas: "X DPIB", nisn: "222" },
  ];

  assert.deepEqual(planImport(masuk, []), { total: 2, diperbarui: 0, baru: 2, takTersentuh: 0 });
});

test("duplikat siswa baru setelah baris ke-400 ditemukan sebelum impor dimulai", () => {
  const masuk = [
    { nama: "SISWA UJI H", kelas: "X DPIB", nisn: "90141001" },
    ...Array.from({ length: 399 }, (_, i) => ({ nama: `SISWA BARU ${i}`, kelas: "X DPIB", nisn: `${30000000 + i}` })),
    { nama: "NAMA LAIN", kelas: "XI TITL 1", nisn: "90.141.001" },
  ];

  assert.throws(() => matchImportRows(masuk, buildMatchIndex([])), (error) => {
    assert.equal(error.code, "duplicate-import-row");
    assert.match(error.message, /baris data ke-1/);
    assert.match(error.message, /baris data ke-401/);
    return true;
  });
});
