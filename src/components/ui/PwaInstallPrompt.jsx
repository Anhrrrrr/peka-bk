import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Download, X } from "lucide-react";
import { PekaMark } from "./PekaMark";

const DISMISSED_KEY = "peka-pwa-install-dismissed";

function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
}

export function PwaInstallPrompt() {
  const [installEvent, setInstallEvent] = useState(null);
  const [hidden, setHidden] = useState(() => isStandalone() || sessionStorage.getItem(DISMISSED_KEY) === "true");

  useEffect(() => {
    function handleInstallPrompt(event) {
      event.preventDefault();
      setInstallEvent(event);
    }

    function handleInstalled() {
      setInstallEvent(null);
      setHidden(true);
      sessionStorage.removeItem(DISMISSED_KEY);
    }

    window.addEventListener("beforeinstallprompt", handleInstallPrompt);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleInstallPrompt);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  if (!installEvent || hidden) return null;

  async function install() {
    await installEvent.prompt();
    const choice = await installEvent.userChoice;
    if (choice.outcome === "accepted") {
      setHidden(true);
    }
    setInstallEvent(null);
  }

  function dismiss() {
    sessionStorage.setItem(DISMISSED_KEY, "true");
    setHidden(true);
  }

  return createPortal(
    <aside className="relative z-10 mx-3 mb-3 mt-4 flex max-w-md items-center gap-2 rounded-2xl bg-navy-950 px-3 py-2.5 text-cream-100 sm:fixed sm:bottom-5 sm:right-5 sm:z-[100] sm:mx-0 sm:my-0 sm:gap-3 sm:border sm:border-white/10 sm:px-4 sm:py-3 sm:shadow-[0_8px_24px_rgba(11,30,61,0.14)]" aria-label="Instal aplikasi PEKA">
      <div className="hidden sm:block"><PekaMark size={40} tone="light" /></div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold">Pasang PEKA<span className="hidden sm:inline"> di perangkat</span></p>
        <p className="hidden text-xs text-cream-100/75 sm:block">Akses lebih cepat dari layar utama.</p>
      </div>
      <button type="button" onClick={install} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-2 text-xs font-bold text-navy-950 hover:bg-amber-400">
        <Download size={14} /> Instal
      </button>
      <button type="button" onClick={dismiss} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-cream-100/75 hover:bg-white/10 hover:text-white" aria-label="Tutup ajakan instalasi">
        <X size={16} />
      </button>
    </aside>,
    document.body,
  );
}
