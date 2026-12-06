import { initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";

initializeApp();
const db = getFirestore();
const region = "asia-southeast2";

function analyze(questions, answers, answerType) {
  const answerMap = new Map(answers.map((item) => [item.questionId, item.value]));
  const groups = {};
  let total = 0;
  let maximum = 0;
  for (const question of questions) {
    const domain = question.domain || "umum";
    const raw = answerMap.get(question.id);
    const score = answerType === "scale_5" ? Math.max(0, Number(raw) - 1) : raw === "ya" ? 1 : 0;
    const max = answerType === "scale_5" ? 4 : 1;
    groups[domain] ??= { score: 0, max: 0 };
    groups[domain].score += score;
    groups[domain].max += max;
    total += score;
    maximum += max;
  }
  const labels = { pribadi: "Pribadi", sosial: "Sosial", belajar: "Belajar", karier: "Karier", umum: "Umum" };
  const domainScores = Object.entries(groups).map(([domain, value]) => ({ domain, label: labels[domain] || domain, percent: value.max ? Math.round((value.score / value.max) * 100) : 0, score: value.score, max: value.max }));
  const totalPercent = maximum ? Math.round((total / maximum) * 100) : 0;
  return { total, maximum, totalPercent, domainScores, level: totalPercent >= 60 ? "tinggi" : totalPercent >= 35 ? "sedang" : "rendah", needsAttention: totalPercent >= 60 };
}

export const openAssessmentRoom = onCall({ region, cors: true, enforceAppCheck: false }, async (request) => {
  const code = String(request.data?.code ?? "").trim().toUpperCase();
  if (!/^[A-Z2-9]{8}$/.test(code)) throw new HttpsError("invalid-argument", "Kode room tidak valid.");
  const snapshot = await db.collection("assessment_rooms").where("kodeRoom", "==", code).limit(1).get();
  if (snapshot.empty || snapshot.docs[0].data().status !== "terbuka") throw new HttpsError("not-found", "Kode tidak ditemukan atau room sudah ditutup.");
  const room = snapshot.docs[0];
  const data = room.data();
  return { id: room.id, judul: data.judul, kelas: data.kelas, targetLabels: data.targetLabels ?? [data.kelas], questions: data.questions, answerConfig: data.answerConfig, participants: (data.participants ?? []).map((item) => ({ studentId: item.studentId, nama: item.nama, kelas: item.kelas })) };
});

export const submitAssessmentResponse = onCall({ region, cors: true, enforceAppCheck: false }, async (request) => {
  const roomId = String(request.data?.roomId ?? "");
  const studentId = String(request.data?.studentId ?? "");
  const answers = request.data?.jawaban;
  if (!roomId || !studentId || !Array.isArray(answers)) throw new HttpsError("invalid-argument", "Data respons tidak lengkap.");
  const roomRef = db.collection("assessment_rooms").doc(roomId);
  const responseRef = roomRef.collection("responses").doc(studentId);
  await db.runTransaction(async (transaction) => {
    const [roomSnapshot, existingResponse] = await Promise.all([transaction.get(roomRef), transaction.get(responseRef)]);
    if (!roomSnapshot.exists || roomSnapshot.data().status !== "terbuka") throw new HttpsError("failed-precondition", "Room sudah ditutup.");
    if (existingResponse.exists) throw new HttpsError("already-exists", "Siswa sudah mengirim respons.");
    const room = roomSnapshot.data();
    const participant = (room.participants ?? []).find((item) => item.studentId === studentId);
    if (!participant) throw new HttpsError("permission-denied", "Siswa tidak terdaftar pada room ini.");
    const questions = room.questions ?? [];
    const allowedIds = new Set(questions.map((item) => item.id));
    if (answers.length !== questions.length || answers.some((item) => !allowedIds.has(item.questionId))) throw new HttpsError("invalid-argument", "Jawaban tidak lengkap.");
    const validValues = room.answerConfig?.type === "scale_5" ? new Set(["1", "2", "3", "4", "5"]) : new Set(["ya", "tidak"]);
    if (answers.some((item) => !validValues.has(String(item.value)))) throw new HttpsError("invalid-argument", "Pilihan jawaban tidak valid.");
    transaction.set(responseRef, { studentId, namaSiswa: participant.nama, nisn: participant.nisn ?? "", kelas: participant.kelas ?? room.kelas, jawaban: answers, analysis: analyze(questions, answers, room.answerConfig?.type), dibuatPada: FieldValue.serverTimestamp() });
  });
  return { success: true };
});
