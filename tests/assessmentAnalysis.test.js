import test from "node:test";
import assert from "node:assert/strict";
import { analyzeAssessment } from "../src/lib/assessmentAnalysis.js";

test("arah positif membalik skor kebutuhan pada jawaban ya/tidak", () => {
  const questions = [
    { id: "q1", domain: "pribadi", sentiment: "positive" },
    { id: "q2", domain: "pribadi", sentiment: "negative" },
  ];
  assert.equal(analyzeAssessment(questions, [{ questionId: "q1", value: "ya" }, { questionId: "q2", value: "tidak" }]).total, 0);
  assert.equal(analyzeAssessment(questions, [{ questionId: "q1", value: "tidak" }, { questionId: "q2", value: "ya" }]).total, 2);
});

test("arah positif membalik skor kebutuhan skala 1-5", () => {
  const questions = [{ id: "q1", domain: "belajar", sentiment: "positive" }];
  assert.equal(analyzeAssessment(questions, [{ questionId: "q1", value: "5" }], "scale_5").total, 0);
  assert.equal(analyzeAssessment(questions, [{ questionId: "q1", value: "1" }], "scale_5").total, 4);
});
