export function isValidResponse(questions, answers, type = "yes_no") {
  if (!Array.isArray(questions) || !questions.length || !Array.isArray(answers) || answers.length !== questions.length) return false;
  return questions.every((question, i) => {
    const answer = answers[i];
    if (!answer || answer.questionId !== question.id) return false;
    if (type === "peer_nomination") {
      const values = answer.values;
      return Array.isArray(values) && values.length === (question.nominationCount || 1)
        && values.every((v) => typeof v === "string" && v.trim().length > 0 && v.length <= 150)
        && new Set(values.map((v) => v.trim().toLowerCase())).size === values.length
        && (!question.requireFirstReason || (typeof answer.reason === "string" && answer.reason.trim().length > 0));
    }
    return type === "scale_5" ? [1, 2, 3, 4, 5, "1", "2", "3", "4", "5"].includes(answer.value) : ["ya", "tidak"].includes(answer.value);
  });
}
