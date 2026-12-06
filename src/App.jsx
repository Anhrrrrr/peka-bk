import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./contexts/AuthContext";
import { ProtectedRoute } from "./components/layout/ProtectedRoute";
import { AppLayout } from "./components/layout/AppLayout";
import { Spinner } from "./components/ui/ui";
import { PwaInstallPrompt } from "./components/ui/PwaInstallPrompt";

const Login = lazy(() => import("./pages/auth/Login"));
const Dashboard = lazy(() =>
  import("./pages/dashboard/Dashboard").then((module) => ({ default: module.Dashboard }))
);
const StudentList = lazy(() =>
  import("./pages/students/StudentList").then((module) => ({ default: module.StudentList }))
);
const StudentImport = lazy(() =>
  import("./pages/students/StudentImport").then((module) => ({ default: module.StudentImport }))
);
const StudentAdd = lazy(() =>
  import("./pages/students/StudentAdd").then((module) => ({ default: module.StudentAdd }))
);
const StudentDetail = lazy(() =>
  import("./pages/students/StudentDetail").then((module) => ({ default: module.StudentDetail }))
);
const AssessmentDashboard = lazy(() =>
  import("./pages/assessments/AssessmentDashboard").then((module) => ({ default: module.AssessmentDashboard }))
);
const AssessmentCreate = lazy(() =>
  import("./pages/assessments/AssessmentCreate").then((module) => ({ default: module.AssessmentCreate }))
);
const AssessmentRoom = lazy(() =>
  import("./pages/assessments/AssessmentRoom").then((module) => ({ default: module.AssessmentRoom }))
);
const AssessmentResults = lazy(() =>
  import("./pages/assessments/AssessmentResults").then((module) => ({ default: module.AssessmentResults }))
);
const StudentAssessment = lazy(() =>
  import("./pages/assessments/StudentAssessment").then((module) => ({ default: module.StudentAssessment }))
);
const CaseDashboard = lazy(() =>
  import("./pages/cases/CaseDashboard").then((module) => ({ default: module.CaseDashboard }))
);
const CaseCreate = lazy(() =>
  import("./pages/cases/CaseCreate").then((module) => ({ default: module.CaseCreate }))
);
const LatenessQuick = lazy(() =>
  import("./pages/cases/LatenessQuick").then((module) => ({ default: module.LatenessQuick }))
);
const StudentLanding = lazy(() => import("./pages/public/StudentLanding"));
const CounselingRequest = lazy(() => import("./pages/public/CounselingRequest"));
const CounselingDashboard = lazy(() =>
  import("./pages/counseling/CounselingDashboard").then((module) => ({ default: module.CounselingDashboard }))
);
const SessionCreate = lazy(() =>
  import("./pages/counseling/SessionCreate").then((module) => ({ default: module.SessionCreate }))
);
const HomeroomAccounts = lazy(() =>
  import("./pages/accounts/HomeroomAccounts").then((module) => ({ default: module.HomeroomAccounts }))
);
const ViolationReports = lazy(() =>
  import("./pages/reports/ViolationReports").then((module) => ({ default: module.ViolationReports }))
);
const LetterCreate = lazy(() => import("./pages/letters/LetterCreate").then((module) => ({ default: module.LetterCreate })));
const LetterHistory = lazy(() => import("./pages/letters/LetterHistory").then((module) => ({ default: module.LetterHistory })));

const AnnualBKReport = lazy(() => import("./pages/reports/AnnualBKReport").then(module => ({ default: module.AnnualBKReport })));

const AcademicYears = lazy(() => import("./pages/settings/AcademicYears").then(module => ({ default: module.AcademicYears })));

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <PwaInstallPrompt />
        <Suspense
          fallback={
            <div className="min-h-screen flex items-center justify-center bg-cream-100">
              <Spinner />
            </div>
          }
        >
        <Routes>
          <Route path="/login" element={<Login />} />

          {/* Akses siswa tanpa login */}
          <Route path="/untuk-siswa" element={<StudentLanding />} />
          <Route path="/room" element={<StudentAssessment />} />
          <Route path="/konseling/ajukan" element={<CounselingRequest />} />

          {/* Area terautentikasi (Guru BK & Wali Kelas) */}
          <Route
            element={
              <ProtectedRoute>
                <AppLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/" element={<Dashboard />} />
            <Route path="/siswa" element={<StudentList />} />
            <Route path="/siswa/:id" element={<StudentDetail />} />
            <Route path="/laporan-pelanggaran" element={<ViolationReports />} />
            <Route path="/keterlambatan" element={<LatenessQuick />} />

            {/* Khusus Guru BK */}
            <Route path="/laporan-bk" element={<ProtectedRoute requireRole="guru_bk"><AnnualBKReport /></ProtectedRoute>} />
            <Route path="/pengaturan/tahun-ajaran" element={<ProtectedRoute requireRole="guru_bk"><AcademicYears /></ProtectedRoute>} />
            <Route path="/surat" element={<ProtectedRoute requireRole="guru_bk"><LetterHistory /></ProtectedRoute>} />
            <Route path="/surat/baru" element={<ProtectedRoute requireRole="guru_bk"><LetterCreate /></ProtectedRoute>} />
            <Route path="/surat/:id" element={<ProtectedRoute requireRole="guru_bk"><LetterCreate /></ProtectedRoute>} />
            <Route
              path="/siswa/tambah"
              element={
                <ProtectedRoute requireRole="guru_bk">
                  <StudentAdd />
                </ProtectedRoute>
              }
            />
            <Route
              path="/siswa/import"
              element={
                <ProtectedRoute requireRole="guru_bk">
                  <StudentImport />
                </ProtectedRoute>
              }
            />
            <Route path="/asesmen" element={<ProtectedRoute requireRole="guru_bk"><AssessmentDashboard /></ProtectedRoute>} />
            <Route path="/asesmen/hasil" element={<ProtectedRoute requireRole="guru_bk"><AssessmentResults /></ProtectedRoute>} />
            <Route path="/asesmen/hasil/:id" element={<ProtectedRoute requireRole="guru_bk"><AssessmentRoom viewMode="results" /></ProtectedRoute>} />
            <Route path="/asesmen/baru" element={<ProtectedRoute requireRole="guru_bk"><AssessmentCreate /></ProtectedRoute>} />
            <Route path="/asesmen/room/:id" element={<ProtectedRoute requireRole="guru_bk"><AssessmentRoom /></ProtectedRoute>} />
            <Route path="/kasus" element={<ProtectedRoute requireRole="guru_bk"><CaseDashboard /></ProtectedRoute>} />
            <Route path="/kasus/baru" element={<ProtectedRoute requireRole="guru_bk"><CaseCreate /></ProtectedRoute>} />
            <Route path="/konseling" element={<ProtectedRoute requireRole="guru_bk"><CounselingDashboard /></ProtectedRoute>} />
            <Route path="/konseling/sesi/baru" element={<ProtectedRoute requireRole="guru_bk"><SessionCreate /></ProtectedRoute>} />
            <Route
              path="/akun-wali-kelas"
              element={
                <ProtectedRoute requireRole="guru_bk">
                  <HomeroomAccounts />
                </ProtectedRoute>
              }
            />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  );
}
