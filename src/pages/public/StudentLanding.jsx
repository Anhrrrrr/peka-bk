import { Link } from "react-router-dom";
import { ArrowRight, BookOpenCheck, ClipboardCheck, HeartHandshake, LockKeyhole, MessageCircleHeart, ShieldCheck, UserRoundCheck } from "lucide-react";
import { PekaWordmark } from "../../components/ui/PekaMark";

const principles = [
  { icon: LockKeyhole, title: "Kerahasiaan", text: "Cerita dan catatan layanan dijaga serta hanya digunakan untuk kepentingan pendampingan." },
  { icon: UserRoundCheck, title: "Kesukarelaan", text: "Kamu berhak memahami proses layanan dan menyampaikan kebutuhan dengan nyaman." },
  { icon: BookOpenCheck, title: "Keterbukaan", text: "Kejujuran membantu Guru BK memahami situasi dan merancang dukungan yang tepat." },
  { icon: HeartHandshake, title: "Kemandirian", text: "Konseling membantu kamu mengenali pilihan dan mengambil keputusan yang bertanggung jawab." },
];

export default function StudentLanding() {
  return (
    <div className="min-h-screen bg-cream-100 text-ink-900">
      <header className="bg-cream-100">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-2 sm:gap-4 sm:px-5 sm:py-3">
          <div className="flex min-w-0 items-center gap-4">
            <PekaWordmark />
          </div>
          <Link to="/login" className="inline-flex min-h-11 shrink-0 items-center rounded-lg px-2 text-sm font-bold leading-tight text-navy-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy-700">
            Portal Guru BK
          </Link>
        </div>
      </header>
      <main>
        <section className="relative overflow-hidden bg-navy-950 text-cream-100">
          <div className="absolute -right-20 -top-24 h-72 w-72 rounded-full bg-amber-500/15 blur-3xl sm:h-96 sm:w-96" />
          <div className="peka-sidebar-grid mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-5 sm:py-20 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
            <div className="relative">
              <h1 className="max-w-3xl font-display text-3xl font-bold leading-tight tracking-[-0.035em] sm:text-5xl">Ada ruang untuk ceritamu.</h1>
              <p className="mt-3 max-w-2xl text-base leading-7 text-cream-100/80 sm:mt-5">
                Kamu tidak harus menghadapi semuanya sendirian. Ajukan waktu bicara dengan Guru BK atau ikuti asesmen dari sekolah.
              </p>
              <div className="mt-6 grid gap-3 sm:mt-8 sm:flex sm:flex-wrap">
                <Link to="/konseling/ajukan" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 py-3 text-sm font-bold text-navy-950 hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                  Ajukan Konseling <ArrowRight size={16} />
                </Link>
                <Link to="/room" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-cream-100/30 bg-white/5 px-5 py-3 text-sm font-bold text-cream-100 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                  Masuk Room Asesmen
                </Link>
              </div>
            </div>
            <div className="relative rounded-2xl bg-white/[0.06] p-5 sm:rounded-[28px] sm:p-6">
              <ShieldCheck className="mb-3 text-amber-400 sm:mb-5" size={30} />
              <h2 className="font-display text-lg font-bold sm:text-xl">Komitmen keamanan data</h2>
              <ul className="mt-3 space-y-2 text-base leading-7 text-cream-100/75 sm:mt-4 sm:space-y-3">
                <li>• Data hanya digunakan untuk layanan BK sekolah.</li>
                <li>• Catatan konseling tidak dapat dibaca siswa lain.</li>
                <li>• Wali kelas tidak melihat isi percakapan rahasia.</li>
                <li>• Akses catatan lengkap dibatasi untuk Guru BK.</li>
              </ul>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-10 sm:px-5 sm:py-16">
          <div className="grid gap-4 lg:grid-cols-2 lg:gap-5">
            <div className="rounded-2xl bg-red-100/45 p-5 sm:rounded-[24px] sm:p-8">
              <ClipboardCheck className="text-red-600" size={28} />
              <h2 className="mt-3 font-display text-lg font-bold sm:mt-4 sm:text-xl">Butuh bantuan segera?</h2>
              <p className="mt-2 text-base leading-7 text-ink-700 sm:mt-3">Formulir ini bukan layanan darurat. Jika kamu merasa tidak aman, mengalami kekerasan, atau ingin menyakiti diri sendiri/orang lain, segera temui Guru BK, guru piket, orang tua, atau orang dewasa tepercaya.</p>
            </div>
            <div className="rounded-2xl bg-amber-50 p-5 sm:rounded-[24px] sm:p-8">
              <MessageCircleHeart className="text-amber-700" size={28} />
              <h2 className="mt-3 font-display text-lg font-bold sm:mt-4 sm:text-xl">Batas kerahasiaan</h2>
              <p className="mt-2 text-base leading-7 text-ink-700 sm:mt-3">Guru BK menjaga kerahasiaan. Namun, bila ada risiko serius terhadap keselamatanmu atau orang lain, Guru BK perlu melibatkan pihak yang tepat untuk memastikan keamanan. Hal ini akan dijelaskan kepadamu sejauh kondisi memungkinkan.</p>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 pb-12 sm:px-5 sm:pb-20">
          <h2 className="max-w-2xl font-display text-2xl font-bold tracking-tight sm:text-3xl">Prinsip layanan BK</h2>
          <div className="mt-5 grid gap-3 sm:mt-8 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
            {principles.map(({ icon: Icon, title, text }) => (
              <article key={title} className="rounded-2xl bg-white p-4 sm:p-5">
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-navy-50 text-navy-700 sm:mb-4"><Icon size={19} /></div>
                <h3 className="font-display font-bold">{title}</h3>
                <p className="mt-1.5 text-base leading-7 text-ink-500 sm:mt-2">{text}</p>
              </article>
            ))}
          </div>
        </section>
      </main>
      <footer className="px-4 py-7 text-center sm:px-5">
        <p className="text-sm text-ink-500">PEKA · Pelayanan Konseling Aktif</p>
      </footer>
    </div>
  );
}
