export function nextRosterSettings(current = {}) {
  return { activeYear: '', draftYear: '', ...current, rosterVersion: (current.rosterVersion || 0) + 1 };
}
export function changesStudentRoster(previous, patch) {
  return ['nama', 'nisn', 'kelas', 'status', 'tahunAjaran'].some(key => Object.hasOwn(patch, key) && previous[key] !== patch[key]);
}
