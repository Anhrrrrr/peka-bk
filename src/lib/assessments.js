import {
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { auth, db } from "./firebase";
import { encodeAnswers } from "./answerCodec";
import {
  generateRoomCode,
  validateParticipants,
  prepareAssessmentRoomData,
} from "./assessmentRoomPrep";

export { generateRoomCode, validateParticipants, prepareAssessmentRoomData };

export const roomsRef = collection(db, "assessment_rooms");

export async function createAssessmentRoom({
  judul,
  kelas,
  targetMode = "class",
  targetLabels,
  participants,
  questions,
  answerConfig,
  templateId = "custom",
}) {
  const currentUid = auth.currentUser?.uid ?? null;
  const { kodeRoom, roomDocData, publicDocData } = prepareAssessmentRoomData({
    judul,
    kelas,
    targetMode,
    targetLabels,
    participants,
    questions,
    answerConfig,
    templateId,
    uid: currentUid,
  });

  const roomRef = doc(roomsRef);
  const publicRef = doc(db, "public_assessment_rooms", roomRef.id);

  const batch = writeBatch(db);
  batch.set(roomRef, {
    ...roomDocData,
    dibuatPada: serverTimestamp(),
  });
  batch.set(publicRef, publicDocData);

  await batch.commit();
  return { id: roomRef.id, kodeRoom };
}

export async function getAssessmentRoom(roomId) {
  const snapshot = await getDoc(doc(db, "assessment_rooms", roomId));
  return snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null;
}

export async function findPublicRoomByCode(code) {
  const roomQuery = query(collection(db, "public_assessment_rooms"), where("kodeRoom", "==", code.trim().toUpperCase()), limit(1));
  const snapshot = await getDocs(roomQuery);
  if (snapshot.empty || snapshot.docs[0].data().status !== "terbuka") return null;
  const room = snapshot.docs[0];
  return { id: room.id, ...room.data() };
}

export async function submitAssessmentResponse(roomId, response, type = "yes_no") {
  const nisn = response.nisn.replace(/\D/g, "");
  return setDoc(doc(db, "assessment_rooms", roomId, "responses", nisn), {
    studentId: nisn,
    nisn,
    namaSiswa: response.namaSiswa.trim(),
    kelas: response.kelas.trim(),
    jawaban: encodeAnswers(response.jawaban, type),
    schemaVersion: 2,
    dibuatPada: serverTimestamp(),
  });
}

export async function closeAssessmentRoom(roomId) {
  const batch = writeBatch(db);
  batch.update(doc(db, "assessment_rooms", roomId), {
    status: "ditutup",
    ditutupPada: serverTimestamp(),
  });
  // Daftar peserta dihapus dari dokumen publik saat room ditutup agar
  // nama & NISN siswa hanya dapat dibaca selama asesmen berlangsung.
  batch.update(doc(db, "public_assessment_rooms", roomId), {
    status: "ditutup",
    participants: deleteField(),
  });
  return batch.commit();
}

export async function deleteAssessmentRoom(roomId) {
  // Hapus seluruh respons subkoleksi terlebih dahulu (subkoleksi tidak ikut terhapus saat parent doc dihapus)
  const responsesSnapshot = await getDocs(collection(db, "assessment_rooms", roomId, "responses"));
  const chunks = [];
  for (let i = 0; i < responsesSnapshot.docs.length; i += 450) {
    chunks.push(responsesSnapshot.docs.slice(i, i + 450));
  }
  for (const chunk of chunks) {
    const batch = writeBatch(db);
    chunk.forEach((responseDoc) => batch.delete(responseDoc.ref));
    await batch.commit();
  }
  const batch = writeBatch(db);
  batch.delete(doc(db, "assessment_rooms", roomId));
  batch.delete(doc(db, "public_assessment_rooms", roomId));
  return batch.commit();
}
