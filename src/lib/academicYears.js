import { auth, db } from './firebase';
import { academicYearDatabase } from './academicYearDatabase';
import { handleAcademicYear } from './academicYearEngine';
export { isActiveStudent, OUTCOME_LABELS, gradeOf, parseSchoolYear, placementError, suggestPlacement } from '../../functions/src/academicYearModel.js';
export async function manageAcademicYear(data) {
  return handleAcademicYear({ auth: auth.currentUser ? { uid: auth.currentUser.uid } : null, data }, academicYearDatabase(db));
}
