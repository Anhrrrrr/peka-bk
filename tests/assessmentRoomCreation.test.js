import test from "node:test";
import assert from "node:assert/strict";
import {
  validateParticipants,
  prepareAssessmentRoomData,
  generateRoomCode,
} from "../src/lib/assessmentRoomPrep.js";

test("generateRoomCode menghasilkan kode 6 karakter alfanumerik yang valid", () => {
  for (let i = 0; i < 50; i++) {
    const code = generateRoomCode();
    assert.equal(code.length, 6);
    assert.match(code, /^[A-Z2-9]{6}$/);
    // Memastikan tidak ada karakter ambigu 0, 1, O, I
    assert.ok(!code.includes("0") && !code.includes("1") && !code.includes("O") && !code.includes("I"));
  }
});

test("validateParticipants menolak daftar peserta kosong", () => {
  assert.throws(() => validateParticipants([]), /Sasaran asesmen belum memiliki peserta/);
  assert.throws(() => validateParticipants(null), /Sasaran asesmen belum memiliki peserta/);
});

test("validateParticipants menolak peserta tanpa nama atau kelas", () => {
  assert.throws(
    () => validateParticipants([{ studentId: "s1", nama: "", nisn: "26211001", kelas: "X TPM" }]),
    /Lengkapi nama dan kelas seluruh peserta/
  );
  assert.throws(
    () => validateParticipants([{ studentId: "s1", nama: "Budi", nisn: "26211001", kelas: "   " }]),
    /Lengkapi nama dan kelas seluruh peserta/
  );
});

test("validateParticipants menolak peserta dengan NIS/NISN kosong atau kurang dari 4 digit", () => {
  assert.throws(
    () => validateParticipants([{ studentId: "s1", nama: "Budi", nisn: "", kelas: "X TPM" }]),
    /Data NIS\/NISN belum lengkap atau tidak valid.*Budi/
  );
  assert.throws(
    () => validateParticipants([{ studentId: "s1", nama: "Andi", nisn: "123", kelas: "X TPM" }]),
    /Data NIS\/NISN belum lengkap atau tidak valid.*Andi/
  );
});

test("validateParticipants membersihkan spasi/format dan mendukung NIS 4 digit hingga NISN 10 digit", () => {
  const input = [
    { studentId: "s1", nama: " Ahmad ", nisn: " 1001 ", kelas: " X TPM " },
    { studentId: "s2", nama: "Budi Santoso", nisn: "0051-2345-67", kelas: "X TPM" },
    { studentId: "s3", nama: "Citra Dewi", nisn: "26211003", kelas: "X TPM" },
  ];
  const cleaned = validateParticipants(input);
  assert.equal(cleaned.length, 3);
  assert.deepEqual(cleaned[0], { studentId: "s1", nama: "Ahmad", nisn: "1001", kelas: "X TPM" });
  assert.deepEqual(cleaned[1], { studentId: "s2", nama: "Budi Santoso", nisn: "0051234567", kelas: "X TPM" });
  assert.deepEqual(cleaned[2], { studentId: "s3", nama: "Citra Dewi", nisn: "26211003", kelas: "X TPM" });
});

test("validateParticipants menolak NIS/NISN ganda", () => {
  const input = [
    { studentId: "s1", nama: "Ahmad", nisn: "26211001", kelas: "X TPM" },
    { studentId: "s2", nama: "Budi", nisn: " 26211001 ", kelas: "X TPM" },
  ];
  assert.throws(() => validateParticipants(input), /Ditemukan NIS\/NISN ganda \(26211001\)/);
});

test("prepareAssessmentRoomData memvalidasi judul dan pertanyaan", () => {
  const participants = [{ studentId: "s1", nama: "Ahmad", nisn: "26211001", kelas: "X TPM" }];
  assert.throws(
    () => prepareAssessmentRoomData({ judul: "", kelas: "X TPM", participants, questions: [{ text: "Q1" }], answerConfig: { type: "yes_no" } }),
    /Judul asesmen wajib diisi/
  );
  assert.throws(
    () => prepareAssessmentRoomData({ judul: "Asesmen", kelas: "X TPM", participants, questions: [], answerConfig: { type: "yes_no" } }),
    /Minimal satu pertanyaan wajib diisi/
  );
  assert.throws(
    () => prepareAssessmentRoomData({ judul: "Asesmen", kelas: "X TPM", participants, questions: [{ text: "   " }], answerConfig: { type: "yes_no" } }),
    /Seluruh pertanyaan kosong/
  );
});

test("prepareAssessmentRoomData menyusun metadata dokumen internal dan publik dengan benar (AKPD ya/tidak)", () => {
  const participants = [
    { studentId: "s1", nama: "Ahmad", nisn: "26211001", kelas: "X TPM" },
    { studentId: "s2", nama: "Budi", nisn: "26211002", kelas: "X TPM" },
  ];
  const questions = [
    { text: "Pertanyaan 1", domain: "pribadi", sentiment: "negative" },
    { text: "Pertanyaan 2", domain: "belajar", sentiment: "positive" },
  ];
  const res = prepareAssessmentRoomData({
    judul: "AKPD Kelas X",
    kelas: "X TPM",
    targetMode: "class",
    participants,
    questions,
    answerConfig: { type: "yes_no" },
    uid: "guru-bk-123",
  });

  assert.equal(res.cleanQuestions.length, 2);
  assert.equal(res.cleanQuestions[0].id, "q1");
  assert.equal(res.cleanQuestions[1].id, "q2");

  // Dokumen internal memuat data peserta dan lookup
  assert.equal(res.roomDocData.status, "terbuka");
  assert.equal(res.roomDocData.dibuatOleh, "guru-bk-123");
  assert.equal(res.roomDocData.jumlahPeserta, 2);
  assert.deepEqual(res.roomDocData.answerKeys, ["q1", "q2"]);
  assert.deepEqual(res.roomDocData.participantNames, ["ahmad", "budi"]);
  assert.deepEqual(res.roomDocData.participantLookup["26211001"], { nama: "Ahmad", kelas: "X TPM" });

  // Dokumen publik kini memuat daftar peserta (tanpa studentId) agar siswa dapat
  // memilih namanya dari dropdown tanpa login. Field ini DIHAPUS saat room ditutup
  // (lihat closeAssessmentRoom) sehingga nama & NISN hanya terbaca selama room terbuka.
  // studentId sengaja tidak disertakan agar ID dokumen siswa tidak terekspos.
  assert.equal(res.publicDocData.status, "terbuka");
  assert.equal(res.publicDocData.participantLookup, undefined);
  assert.equal(res.publicDocData.participantNames, undefined);
  assert.deepEqual(res.publicDocData.participants, [
    { nisn: "26211001", nama: "Ahmad", kelas: "X TPM" },
    { nisn: "26211002", nama: "Budi", kelas: "X TPM" },
  ]);
  // Pastikan tidak ada field identitas internal yang bocor ke dokumen publik
  for (const p of res.publicDocData.participants) {
    assert.deepEqual(Object.keys(p).sort(), ["kelas", "nama", "nisn"]);
  }
  assert.equal(res.publicDocData.kodeRoom, res.kodeRoom);
});

test("prepareAssessmentRoomData menyusun metadata untuk sosiometri dengan benar", () => {
  const participants = [
    { studentId: "s1", nama: "Ahmad", nisn: "26211001", kelas: "X TPM" },
    { studentId: "s2", nama: "Budi", nisn: "26211002", kelas: "X TPM" },
    { studentId: "s3", nama: "Citra", nisn: "26211003", kelas: "X TPM" },
  ];
  const questions = [
    { text: "Siapa teman belajar?", domain: "belajar", nominationCount: 2, requireFirstReason: true },
    { text: "Siapa teman bermain?", domain: "sosial", nominationCount: 1 },
  ];
  const res = prepareAssessmentRoomData({
    judul: "Sosiometri Kelas",
    kelas: "X TPM",
    participants,
    questions,
    answerConfig: { type: "peer_nomination", nominationCount: 2, requireFirstReason: true },
  });

  assert.deepEqual(res.roomDocData.answerKeys, ["q1_0", "q1_1", "q2_0"]);
  assert.deepEqual(res.roomDocData.reasonKeys, ["q1"]);
});
