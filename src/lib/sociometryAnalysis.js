function normalize(value) {
  return String(value ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/gi, "").toLowerCase();
}

function categoryFor(positiveChoices, negativeChoices) {
  if (positiveChoices === 0 && negativeChoices === 0) return "Belum terlihat";
  if (positiveChoices > 0 && negativeChoices === 0) return "Penerimaan positif";
  if (positiveChoices === 0 && negativeChoices > 0) return "Perlu dicermati";
  return "Menonjol — perlu konteks";
}

export function analyzeSociometry(questions = [], responses = [], participants = []) {
  const participantByName = new Map(participants.map((item) => [normalize(item.nama), item]));
  const participantByNisn = new Map(participants.map((item) => [String(item.nisn || ""), item]));
  const questionById = new Map(questions.map((item) => [item.id, item]));
  const nodes = participants.map((item) => ({ ...item, positiveChoices: 0, negativeChoices: 0, totalChoices: 0, chosenBy: new Set(), byDomain: {}, byQuestion: {} }));
  const nodeById = new Map(nodes.map((item) => [item.studentId, item]));
  const edgeMap = new Map();
  let matched = 0;
  let unmatched = 0;

  responses.forEach((response) => {
    const respondent = participantByNisn.get(String(response.nisn || ""));
    response.jawaban?.forEach((answer) => {
      const question = questionById.get(answer.questionId) || {};
      const sentiment = question.sentiment === "negative" ? "negative" : "positive";
      const values = Array.isArray(answer.values) ? answer.values : [answer.value];
      values.filter(Boolean).forEach((value, choiceIndex) => {
        const chosen = participantByName.get(normalize(value));
        if (!chosen || !respondent || chosen.studentId === respondent.studentId) { unmatched += 1; return; }
        const node = nodeById.get(chosen.studentId);
        node.totalChoices += 1;
        node[`${sentiment}Choices`] += 1;
        node.chosenBy.add(respondent.studentId);
        node.byDomain[question.domain || "umum"] = (node.byDomain[question.domain || "umum"] || 0) + 1;
        node.byQuestion[answer.questionId] ??= { count: 0, chosenBy: new Set() };
        node.byQuestion[answer.questionId].count += 1;
        node.byQuestion[answer.questionId].chosenBy.add(respondent.studentId);
        const edgeKey = `${respondent.studentId}|${chosen.studentId}|${sentiment}`;
        const edge = edgeMap.get(edgeKey) || { sourceId: respondent.studentId, targetId: chosen.studentId, sentiment, weight: 0, questionWeights: {}, questionRanks: {} };
        edge.weight += 1;
        edge.questionWeights[answer.questionId] = (edge.questionWeights[answer.questionId] || 0) + 1;
        edge.questionRanks[answer.questionId] = choiceIndex + 1;
        edgeMap.set(edgeKey, edge);
        matched += 1;
      });
    });
  });

  const edges = [...edgeMap.values()];
  const directed = new Set(edges.map((edge) => `${edge.sourceId}|${edge.targetId}|${edge.sentiment}`));
  const reciprocalPairs = [];
  const seenPairs = new Set();
  edges.forEach((edge) => {
    const pair = [edge.sourceId, edge.targetId].sort().join("|");
    const pairKey = `${pair}|${edge.sentiment}`;
    if (!seenPairs.has(pairKey) && directed.has(`${edge.targetId}|${edge.sourceId}|${edge.sentiment}`)) {
      seenPairs.add(pairKey);
      reciprocalPairs.push({ sourceId: edge.sourceId, targetId: edge.targetId, sentiment: edge.sentiment });
    }
  });

  const ranking = nodes.map((node) => ({ ...node, uniqueChoosers: node.chosenBy.size, chosenBy: undefined, byQuestion: Object.fromEntries(Object.entries(node.byQuestion).map(([id, value]) => [id, { count: value.count, uniqueChoosers: value.chosenBy.size }])), category: categoryFor(node.positiveChoices, node.negativeChoices) }))
    .sort((a, b) => b.positiveChoices - a.positiveChoices || a.negativeChoices - b.negativeChoices || a.nama.localeCompare(b.nama, "id"));
  const questionTabulations = questions.map((question) => ({
    questionId: question.id,
    text: question.text,
    sentiment: question.sentiment === "negative" ? "negative" : "positive",
    rows: ranking.map((node) => ({ studentId: node.studentId, nama: node.nama, nisn: node.nisn, kelas: node.kelas, count: node.byQuestion[question.id]?.count || 0, uniqueChoosers: node.byQuestion[question.id]?.uniqueChoosers || 0 }))
      .sort((a, b) => b.count - a.count || a.nama.localeCompare(b.nama, "id")),
  }));
  return {
    ranking,
    isolated: ranking.filter((item) => item.totalChoices === 0),
    attention: ranking.filter((item) => item.negativeChoices > 0 && item.positiveChoices === 0),
    edges,
    reciprocalPairs,
    questionTabulations,
    matched,
    unmatched,
  };
}
