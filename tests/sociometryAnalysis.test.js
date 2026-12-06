import test from "node:test";
import assert from "node:assert/strict";
import { analyzeSociometry } from "../src/lib/sociometryAnalysis.js";

test("sosiometri mencocokkan nama dan mengabaikan pilihan diri sendiri", () => {
  const participants = [
    { studentId: "a", nisn: "1", nama: "Andi", kelas: "X" },
    { studentId: "b", nisn: "2", nama: "Béla Putri", kelas: "X" },
    { studentId: "c", nisn: "3", nama: "Citra", kelas: "X" },
  ];
  const questions = [{ id: "q1", domain: "belajar" }];
  const responses = [
    { nisn: "1", jawaban: [{ questionId: "q1", value: "Bela Putri" }] },
    { nisn: "2", jawaban: [{ questionId: "q1", value: "BÉLA PUTRI" }] },
  ];
  const result = analyzeSociometry(questions, responses, participants);
  assert.equal(result.ranking[0].nama, "Béla Putri");
  assert.equal(result.ranking[0].totalChoices, 1);
  assert.equal(result.matched, 1);
  assert.equal(result.unmatched, 1);
  assert.equal(result.isolated.length, 2);
});

test("sosiometri mengolah tiga nominasi, penolakan, dan relasi timbal balik", () => {
  const questions = [
    { id: "q1", domain: "sosial", sentiment: "positive" },
    { id: "q2", domain: "sosial", sentiment: "negative" },
  ];
  const participants = [
    { studentId: "a", nisn: "1", nama: "Ani", kelas: "X" },
    { studentId: "b", nisn: "2", nama: "Budi", kelas: "X" },
    { studentId: "c", nisn: "3", nama: "Cici", kelas: "X" },
    { studentId: "d", nisn: "4", nama: "Dedi", kelas: "X" },
  ];
  const responses = [
    { nisn: "1", jawaban: [{ questionId: "q1", values: ["Budi", "Cici", "Dedi"] }, { questionId: "q2", values: ["Cici"] }] },
    { nisn: "2", jawaban: [{ questionId: "q1", values: ["Ani"] }] },
  ];
  const result = analyzeSociometry(questions, responses, participants);
  assert.equal(result.matched, 5);
  assert.equal(result.ranking.find((item) => item.studentId === "c").negativeChoices, 1);
  assert.equal(result.reciprocalPairs.length, 1);
  assert.equal(result.edges.length, 5);
  assert.equal(result.questionTabulations[0].rows[0].count, 1);
  assert.equal(result.edges.find((edge) => edge.sourceId === "a" && edge.targetId === "b").questionWeights.q1, 1);
});
