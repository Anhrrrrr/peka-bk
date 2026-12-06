import { NavLink } from "react-router-dom";
import { useAuth } from "../../contexts/auth-context";
import { PekaWordmark } from "../ui/PekaMark";
import {
  LayoutDashboard,
  Users,
  ClipboardList,
  ShieldAlert,
  CalendarHeart,
  UserCog,
  FileWarning,
  FileText,
  BarChart3,
  Clock3,
  LogOut,
  CalendarRange,
  FileBarChart,
} from "lucide-react";

const guruBkMenu = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/siswa", label: "Data Siswa", icon: Users },
  { to: "/asesmen", label: "Pelaksanaan Asesmen", icon: ClipboardList, end: true },
  { to: "/asesmen/hasil", label: "Data & Hasil", icon: BarChart3 },
  { to: "/kasus", label: "Kasus & Pelanggaran", icon: ShieldAlert },
  { to: "/keterlambatan", label: "Catat Keterlambatan", icon: Clock3 },
  { to: "/laporan-pelanggaran", label: "Laporan Wali Kelas", icon: FileWarning },
  { to: "/konseling", label: "Konseling", icon: CalendarHeart },
  { to: "/surat", label: "Persuratan", icon: FileText },
  { to: "/akun-wali-kelas", label: "Akun Wali Kelas", icon: UserCog },
  { to: "/laporan-bk", label: "Laporan Tahunan BK", icon: FileBarChart },
  { to: "/pengaturan/tahun-ajaran", label: "Tahun Ajaran", icon: CalendarRange },
];

const waliKelasMenu = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/siswa", label: "Siswa Kelas Saya", icon: Users },
  { to: "/keterlambatan", label: "Catat Keterlambatan", icon: Clock3 },
  { to: "/laporan-pelanggaran", label: "Laporkan Pelanggaran", icon: FileWarning },
];

export function Sidebar({ mobile = false, onNavigate }) {
  const { profile, logout, isGuruBK } = useAuth();
  const menu = isGuruBK ? guruBkMenu : waliKelasMenu;

  return (
    <aside className={`${mobile ? "flex w-full" : "hidden lg:flex w-[17.5rem] sticky top-0"} peka-sidebar-grid relative flex-col shrink-0 bg-navy-950 text-cream-100 h-screen overflow-hidden ${mobile ? "h-[100dvh]" : ""}`}>
      <div className="absolute -top-20 -right-16 h-56 w-56 rounded-full bg-amber-500/10 blur-3xl" />
      <div className={`relative ${mobile ? "px-5 pb-4 pt-4" : "px-6 pb-8 pt-7"}`}>
        <PekaWordmark tone="light" />
        <div className={`${mobile ? "mt-3" : "mt-5"} flex items-center gap-2 rounded-xl border border-cream-100/10 bg-white/5 px-3 py-2.5`}>
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-600 opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-green-600" />
          </span>
          <p className="text-[11px] font-semibold tracking-wide text-cream-100/65">Sistem layanan BK aktif</p>
        </div>
      </div>

      <nav aria-label="Navigasi utama" className="relative flex-1 space-y-1 overflow-y-auto px-4">
        <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-cream-100/35">Ruang kerja</p>
        {menu.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={onNavigate}
            className={({ isActive }) =>
              `group relative flex min-h-11 items-center gap-3 px-3 py-3 rounded-xl text-sm font-semibold transition-all ${
                isActive
                  ? "bg-cream-100 text-navy-950 shadow-[0_8px_20px_rgba(0,0,0,0.12)]"
                  : "text-cream-100/65 hover:bg-white/[0.07] hover:text-cream-100"
              }`
            }
          >
            <Icon size={18} strokeWidth={1.8} />
            {label}
          </NavLink>
        ))}
      </nav>

      <div className="relative m-4 rounded-2xl border border-cream-100/10 bg-white/[0.055] p-3">
        <div className="flex items-center gap-3 px-1 py-1 mb-2">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500 font-display text-sm font-extrabold text-navy-950">
            {(profile?.nama ?? "P").slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0">
          <p className="text-sm font-semibold truncate">{profile?.nama ?? "Pengguna"}</p>
          <p className="text-[11px] text-cream-100/45">
            {isGuruBK ? "Guru BK" : "Wali Kelas"}
          </p>
          </div>
        </div>
        <button
          type="button"
          onClick={logout}
          className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-xs font-semibold text-cream-100/70 transition-colors hover:bg-white/[0.07] hover:text-cream-100"
        >
          <LogOut size={17} />
          Keluar
        </button>
      </div>
    </aside>
  );
}
