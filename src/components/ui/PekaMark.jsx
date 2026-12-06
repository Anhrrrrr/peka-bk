// Saling Mendengar: dua sosok setara dengan ruang percakapan di tengah.
export function PekaMark({ size = 40, tone = "amber" }) {
  const asset = tone === "light" || tone === "cream"
    ? "peka-mark-light.svg"
    : "peka-mark.svg";

  return (
    <img
      src={`/branding/${asset}`}
      alt="PEKA — Saling Mendengar"
      width={size}
      height={size * 0.82}
      className="block shrink-0 object-contain"
      style={{ width: size, height: size * 0.82 }}
    />
  );
}

export function PekaWordmark({ tone = "dark" }) {
  const light = tone === "light";
  return (
    <div className="flex shrink-0 items-center gap-3">
      <PekaMark size={44} tone={light ? "light" : "amber"} />
      <div className="leading-tight">
        <p className={`font-display text-[22px] font-extrabold tracking-[-0.04em] ${light ? "text-white" : "text-navy-950"}`}>
          PEKA
        </p>
        <p className={`mt-0.5 hidden text-[11px] font-medium leading-snug min-[360px]:block ${light ? "text-cream-100/80" : "text-ink-500"}`}>
          Pelayanan Konseling Aktif
        </p>
      </div>
    </div>
  );
}
