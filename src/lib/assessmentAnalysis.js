import { DOMAIN_LABELS } from "../data/akpdTemplates.js";

export function analyzeAssessment(questions = [], answers = [], answerType = "yes_no") {
  const answerMap = new Map(answers.map((item) => [item.questionId, item.value]));
  const groups = {};
  let total = 0;
  let maximum = 0;
  questions.forEach((question) => {
    const domain = question.domain || "umum";
    const raw = answerMap.get(question.id);
    const valid = answerType === "scale_5" ? [1, 2, 3, 4, 5, "1", "2", "3", "4", "5"].includes(raw) : ["ya", "tidak"].includes(raw);
    const baseScore = answerType === "scale_5" && valid ? Number(raw) - 1 : raw === "ya" ? 1 : 0;
    const max = answerType === "scale_5" ? 4 : 1;
    const score = !valid ? 0 : question.sentiment === "positive" ? max - baseScore : baseScore;
    groups[domain] ??= { score: 0, max: 0 };
    groups[domain].score += score;
    groups[domain].max += max;
    total += score;
    maximum += max;
  });
  const domainScores = Object.entries(groups).map(([domain, value]) => ({ domain, label: DOMAIN_LABELS[domain] ?? domain, percent: value.max ? Math.round((value.score / value.max) * 100) : 0, score: value.score, max: value.max }));
  const totalPercent = maximum ? Math.round((total / maximum) * 100) : 0;
  return { total, maximum, totalPercent, domainScores, level: totalPercent >= 60 ? "tinggi" : totalPercent >= 35 ? "sedang" : "rendah", needsAttention: totalPercent >= 60 };
}

export function aggregateAssessment(questions, responses, answerType) {
  const individual = responses.map((response) => ({ ...response, analysis: analyzeAssessment(questions, response.jawaban, answerType) }));
  const domains = {};
  individual.forEach((item) => item.analysis.domainScores.forEach((domain) => { domains[domain.domain] ??= { label: domain.label, total: 0, count: 0 }; domains[domain.domain].total += domain.percent; domains[domain.domain].count += 1; }));
  return { individual, domainAverages: Object.entries(domains).map(([domain, value]) => ({ domain, label: value.label, percent: value.count ? Math.round(value.total / value.count) : 0 })), attention: individual.filter((item) => item.analysis.needsAttention).sort((a, b) => b.analysis.totalPercent - a.analysis.totalPercent) };
}
