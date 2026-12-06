import { useEffect, useRef, useState } from "react";
import { Outlet } from "react-router-dom";
import { Sidebar } from "./Sidebar";
import { PekaWordmark } from "../ui/PekaMark";
import { Menu, X } from "lucide-react";

export function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuButtonRef = useRef(null);
  const closeButtonRef = useRef(null);
  const menuDialogRef = useRef(null);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    const menuButton = menuButtonRef.current;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    function onKeyDown(event) {
      if (event.key === "Escape") {
        setMobileOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = [...(menuDialogRef.current?.querySelectorAll("a[href], button:not([disabled])") ?? [])];
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    function onBreakpointChange(event) {
      if (event.matches) setMobileOpen(false);
    }

    const desktop = window.matchMedia("(min-width: 1024px)");
    desktop.addEventListener("change", onBreakpointChange);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      desktop.removeEventListener("change", onBreakpointChange);
      document.removeEventListener("keydown", onKeyDown);
      menuButton?.focus();
    };
  }, [mobileOpen]);

  return (
    <div className="flex min-h-screen bg-transparent">
      <Sidebar />

      {/* Menu layar penuh agar seluruh tujuan mudah dibaca dan disentuh di ponsel. */}
      {mobileOpen && (
        <div ref={menuDialogRef} id="peka-mobile-menu" className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu PEKA">
            <button ref={closeButtonRef} type="button" onClick={() => setMobileOpen(false)} className="absolute right-4 top-3 z-10 flex h-11 w-11 items-center justify-center rounded-xl text-cream-100 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400" aria-label="Tutup menu">
              <X size={20} />
            </button>
            <Sidebar mobile onNavigate={() => setMobileOpen(false)} />
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col" aria-hidden={mobileOpen ? true : undefined}>
        {/* Topbar mobile */}
        <div className="sticky top-0 z-30 flex min-h-14 items-center justify-between border-b border-ink-100 bg-white px-4 py-1 lg:hidden">
          <PekaWordmark />
          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setMobileOpen(true)}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-ink-700 hover:bg-ink-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy-600"
            aria-label="Buka menu navigasi"
            aria-controls="peka-mobile-menu"
            aria-expanded={mobileOpen}
          >
            <Menu size={20} />
          </button>
        </div>

        <main className="peka-page-enter mx-auto w-full max-w-[92rem] flex-1 p-4 sm:p-8 lg:p-10">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
