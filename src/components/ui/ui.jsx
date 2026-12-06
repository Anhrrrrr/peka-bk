// Kumpulan komponen UI dasar PEKA — dipakai berulang di seluruh halaman
// supaya tampilan konsisten tanpa duplikasi styling.

export function Button({
  as: Tag = "button",
  variant = "primary",
  size = "md",
  className = "",
  children,
  ...props
}) {
  const base =
    "inline-flex min-h-11 max-w-full items-center justify-center gap-2 text-center font-semibold transition-all duration-150 sm:min-h-0 disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy-600 active:translate-y-px";
  const sizes = {
    sm: "text-sm px-3 py-1.5 rounded-lg",
    md: "text-sm px-4 py-2.5 rounded-xl",
    lg: "text-base px-5 py-3 rounded-xl",
  };
  const variants = {
    primary: "bg-navy-900 text-cream-100 shadow-[0_6px_16px_rgba(11,30,61,0.16)] hover:bg-navy-800 hover:-translate-y-0.5",
    accent: "bg-amber-500 text-navy-950 shadow-[0_6px_16px_rgba(242,169,60,0.2)] hover:bg-amber-400 hover:-translate-y-0.5",
    outline: "border border-ink-200 text-ink-900 hover:border-navy-200 hover:bg-navy-50 bg-white",
    ghost: "text-ink-700 hover:bg-ink-100",
    danger: "bg-red-600 text-white hover:bg-red-600/90",
  };
  return (
    <Tag className={`${base} ${sizes[size]} ${variants[variant]} ${className}`} {...props}>
      {children}
    </Tag>
  );
}

export function Card({ className = "", children, ...props }) {
  return (
    <div
      className={`bg-white/95 border border-ink-100 rounded-[18px] shadow-[0_8px_30px_rgba(20,51,94,0.055)] ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function Badge({ tone = "neutral", children, className = "" }) {
  const tones = {
    neutral: "bg-ink-100 text-ink-700",
    navy: "bg-navy-100 text-navy-800",
    amber: "bg-amber-100 text-amber-700",
    red: "bg-red-100 text-red-600",
    green: "bg-green-100 text-green-600",
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function Input({ label, hint, error, className = "", id, ...props }) {
  return (
    <label className="block" htmlFor={id}>
      {label && (
        <span className="block text-sm font-medium text-ink-700 mb-1.5">{label}</span>
      )}
      <input
        id={id}
        className={`min-h-11 w-full rounded-xl border px-3.5 py-2.5 text-base sm:text-sm text-ink-900 placeholder:text-ink-300 bg-white outline-none transition-colors focus:border-navy-600 focus:ring-2 focus:ring-navy-100 ${
          error ? "border-red-600" : "border-ink-200"
        } ${className}`}
        {...props}
      />
      {hint && !error && <span className="block text-xs text-ink-500 mt-1.5">{hint}</span>}
      {error && <span className="block text-xs text-red-600 mt-1.5">{error}</span>}
    </label>
  );
}

export function Select({ label, className = "", id, children, ...props }) {
  return (
    <label className="block" htmlFor={id}>
      {label && (
        <span className="block text-sm font-medium text-ink-700 mb-1.5">{label}</span>
      )}
      <select
        id={id}
        className={`min-h-11 w-full rounded-xl border border-ink-200 px-3.5 py-2.5 text-base sm:text-sm text-ink-900 bg-white outline-none transition-colors focus:border-navy-600 focus:ring-2 focus:ring-navy-100 ${className}`}
        {...props}
      >
        {children}
      </select>
    </label>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-10 px-5 sm:py-16 sm:px-6">
      {Icon && (
        <div className="w-12 h-12 rounded-full bg-navy-50 text-navy-600 flex items-center justify-center mb-4">
          <Icon size={22} />
        </div>
      )}
      <h3 className="font-display font-semibold text-ink-900 mb-1">{title}</h3>
      {description && <p className="text-sm text-ink-500 max-w-sm mb-5">{description}</p>}
      {action}
    </div>
  );
}

export function Spinner({ className = "" }) {
  return (
    <div
      className={`w-5 h-5 rounded-full border-2 border-ink-200 border-t-navy-700 animate-spin ${className}`}
    />
  );
}

export function PageHeader({ eyebrow, title, description, actions }) {
  return (
    <div className="mb-5 flex min-w-0 flex-wrap items-end justify-between gap-3 sm:mb-7 sm:gap-5">
      <div className="relative min-w-0 flex-1 pl-4 before:absolute before:left-0 before:top-1 before:h-10 before:w-1 before:rounded-full before:bg-amber-500">
        {eyebrow && (
          <p className="text-[11px] font-bold tracking-[0.16em] uppercase text-amber-700 mb-1.5">
            {eyebrow}
          </p>
        )}
        <h1 className="font-display text-[1.4rem] leading-tight font-bold tracking-[-0.025em] text-ink-900 sm:text-[1.7rem]">{title}</h1>
        {description && <p className="text-sm text-ink-500 mt-1.5 max-w-xl">{description}</p>}
      </div>
      {actions && <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto sm:shrink-0">{actions}</div>}
    </div>
  );
}
