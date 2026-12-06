import { roomValidationMetadata } from "./answerCodec.js";

export function generateRoomCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 6 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
}

export function validateParticipants(participants) {
  if (!participants || !Array.isArray(participants) || participants.length === 0) {
    throw new Error("Sasaran asesmen belum memiliki peserta.");
  }

  const cleanParticipants = participants.map((p) => {
    const rawNisn = String(p.nisn ?? "").trim();
    const cleanNisn = rawNisn.replace(/\D/g, "");
    return {
      studentId: String(p.studentId || p.id || "").trim(),
      nama: String(p.nama || "").trim(),
      nisn: cleanNisn,
      kelas: String(p.kelas || "").trim(),
    };
  });

  const invalidNameOrClass = cleanParticipants.filter((p) => !p.nama || !p.kelas);
  if (invalidNameOrClass.length > 0) {
    throw new Error("Lengkapi nama dan kelas seluruh peserta sebelum membuat room.");
  }

  // Mendukung NIS lokal (minimal 4 digit) hingga NISN nasional (10 digit)
  const invalidNisn = cleanParticipants.filter((p) => !/^\d{4,20}$/.test(p.nisn));
  if (invalidNisn.length > 0) {
    const sample = invalidNisn.slice(0, 3).map((p) => p.nama || "Tanpa Nama").join(", ");
    const more = invalidNisn.length > 3 ? ` dan ${invalidNisn.length - 3} lainnya` : "";
    throw new Error(`Data NIS/NISN belum lengkap atau tidak valid (minimal 4 digit angka) pada peserta: ${sample}${more}. Lengkapi data di menu Siswa terlebih dahulu.`);
  }

  const nisnCounts = new Map();
  cleanParticipants.forEach((p) => {
    nisnCounts.set(p.nisn, (nisnCounts.get(p.nisn) || 0) + 1);
  });
  const duplicates = [...nisnCounts.entries()].filter(([, count]) => count > 1).map(([nisn]) => nisn);
  if (duplicates.length > 0) {
    const sampleDupes = duplicates.slice(0, 3).join(", ");
    throw new Error(`Ditemukan NIS/NISN ganda (${sampleDupes}). Pastikan setiap peserta memiliki NIS/NISN unik sebelum membuat room.`);
  }

  return cleanParticipants;
}

export function prepareAssessmentRoomData({
  judul,
  kelas,
  targetMode = "class",
  targetLabels,
  participants,
  questions,
  answerConfig,
  templateId = "custom",
  uid = null,
}) {
  if (!judul || !judul.trim()) {
    throw new Error("Judul asesmen wajib diisi.");
  }
  if (!questions || !Array.isArray(questions) || questions.length === 0) {
    throw new Error("Minimal satu pertanyaan wajib diisi.");
  }

  const cleanParticipants = validateParticipants(participants);

  const cleanQuestions = questions
    .map((question, index) => {
      const text = typeof question === "string" ? question.trim() : (question.text || "").trim();
      return {
        id: `q${index + 1}`,
        text,
        domain: question.domain || "umum",
        ...(question.sentiment ? { sentiment: question.sentiment } : {}),
        ...(question.nominationCount ? { nominationCount: question.nominationCount } : {}),
        ...(question.requireFirstReason ? { requireFirstReason: true } : {}),
      };
    })
    .filter((q) => q.text.length > 0);

  if (!cleanQuestions.length) {
    throw new Error("Seluruh pertanyaan kosong. Masukkan minimal satu pertanyaan.");
  }

  const type = answerConfig?.type || "yes_no";
  const kodeRoom = generateRoomCode();
  const validationMeta = roomValidationMetadata(cleanQuestions, cleanParticipants, type);

  const resolvedKelas = (kelas || "").trim();
  const resolvedTargetLabels = Array.isArray(targetLabels) && targetLabels.length > 0
    ? targetLabels
    : [resolvedKelas];

  const roomDocData = {
    judul: judul.trim(),
    kelas: resolvedKelas,
    targetMode,
    targetLabels: resolvedTargetLabels,
    templateId,
    kodeRoom,
    questions: cleanQuestions,
    answerConfig,
    participants: cleanParticipants,
    ...validationMeta,
    jumlahPeserta: cleanParticipants.length,
    status: "terbuka",
    dibuatOleh: uid,
  };

  const publicDocData = {
    judul: judul.trim(),
    kelas: resolvedKelas,
    targetMode,
    targetLabels: resolvedTargetLabels,
    templateId,
    kodeRoom,
    questions: cleanQuestions,
    answerConfig,
    participants: cleanParticipants.map((p) => ({ nisn: p.nisn, nama: p.nama, kelas: p.kelas })),
    status: "terbuka",
  };

  return {
    cleanParticipants,
    cleanQuestions,
    kodeRoom,
    roomDocData,
    publicDocData,
  };
}
