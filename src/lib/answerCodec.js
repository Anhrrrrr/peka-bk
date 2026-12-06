export function encodeAnswers(answers, type) {
  if (type !== 'peer_nomination') return Object.fromEntries(answers.map(a => [a.questionId, String(a.value)]));
  return {
    choices: Object.fromEntries(answers.flatMap(a => a.values.map((v, i) => [`${a.questionId}_${i}`, v.trim().toLowerCase()]))),
    reasons: Object.fromEntries(answers.filter(a => a.reason?.trim()).map(a => [a.questionId, a.reason.trim()])),
  };
}

export function decodeAnswers(questions = [], answers, type) {
  if (Array.isArray(answers)) return answers;
  if (!answers || typeof answers !== 'object') return [];
  return questions.map(q => type === 'peer_nomination'
    ? { questionId: q.id, values: Array.from({length:q.nominationCount || 1}, (_,i) => answers.choices?.[`${q.id}_${i}`] ?? ''), reason: answers.reasons?.[q.id] || '' }
    : { questionId: q.id, value: answers[q.id] });
}

export function roomValidationMetadata(questions, participants, type) {
  return {
    participantLookup: Object.fromEntries(participants.map(p => [p.nisn, {nama:p.nama.trim(), kelas:p.kelas.trim()}])),
    participantNames: participants.map(p => p.nama.trim().toLowerCase()),
    answerKeys: type === 'peer_nomination' ? questions.flatMap(q => Array.from({length:q.nominationCount || 1}, (_,i) => `${q.id}_${i}`)) : questions.map(q => q.id),
    reasonKeys: questions.filter(q => q.requireFirstReason).map(q => q.id),
  };
}
