// Template surat menyediakan ruang untuk tanda tangan manual.
export const LETTER_TYPES = [
  { id: "panggilan", label: "Surat Panggilan Orang Tua", description: "Undangan konsultasi dan tanda terima orang tua.", paper: "legal" },
  { id: "wajib_lapor", label: "Keterangan Wajib Lapor", description: "Lembar pemantauan kedatangan, kepulangan, dan paraf.", paper: "A4" },
  { id: "pengunduran", label: "Surat Pengunduran Diri", description: "Permohonan orang tua; bukan keputusan otomatis dari sistem.", paper: "A4" },
  { id: "pengembalian", label: "Berita Acara Pengembalian ke Orang Tua", description: "Dokumentasi keputusan sekolah yang telah ditetapkan.", paper: "A4" },
];

import { localDate } from "./dates.js";

export { localDate };

export function initialLetterForm(student, profile = {}) {
  return {
    namaSiswa: student.nama || "", nisn: student.nisn || "", kelas: student.kelas || "",
    namaOrangTua: student.namaOrangTua || "", nomorTeleponSiswa: student.nomorTeleponSiswa || "",
    nomorTeleponOrangTua: student.nomorTeleponOrangTua || "", pekerjaanOrangTua: "", alamatOrangTua: "",
    tanggalSurat: localDate(), nomorSurat: "", tahap: "I", tanggalPertemuan: "", waktu: "",
    tempat: "Ruang BK", namaGuru: profile.nama || "", nipGuru: "",
    namaKepala: "", nipKepala: "", alasan: "", tanggalRapat: "", pelanggaran: "", keputusan: "",
    namaWakasek: "", nipWakasek: "", jumlahBaris: "20",
  };
}

export function validateLetter(type, form) {
  if (!LETTER_TYPES.some((item) => item.id === type)) return ["Jenis surat tidak valid."];
  const fields = { namaSiswa: "nama siswa", nisn: "NIS/NISN", kelas: "kelas", tanggalSurat: "tanggal surat" };
  if (type === "panggilan") Object.assign(fields, { nomorSurat: "nomor surat", tanggalPertemuan: "tanggal pertemuan", waktu: "waktu pertemuan", tempat: "tempat pertemuan", namaGuru: "nama Guru BK", namaKepala: "nama kepala sekolah" });
  if (type === "pengunduran") Object.assign(fields, { namaOrangTua: "nama orang tua", pekerjaanOrangTua: "pekerjaan orang tua", alamatOrangTua: "alamat orang tua", alasan: "alasan pengunduran diri" });
  if (type === "pengembalian") Object.assign(fields, { nomorSurat: "nomor surat", tanggalRapat: "tanggal rapat", pelanggaran: "fakta pelanggaran terverifikasi", keputusan: "keputusan resmi sekolah", namaWakasek: "nama Wakasek Kesiswaan" });
  const errors = Object.entries(fields).filter(([key]) => !String(form[key] || "").trim()).map(([, label]) => `Lengkapi ${label}.`);
  for (const key of ["tanggalSurat", ...(type === "panggilan" ? ["tanggalPertemuan"] : []), ...(type === "pengembalian" ? ["tanggalRapat"] : [])]) {
    const value = form[key];
    if (value && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || localDate(new Date(`${value}T12:00:00`)) !== value)) errors.push("Tanggal tidak valid.");
  }
  if (type === "wajib_lapor" && (!Number.isInteger(Number(form.jumlahBaris)) || Number(form.jumlahBaris) < 1 || Number(form.jumlahBaris) > 20)) errors.push("Jumlah baris harus 1–20.");
  return errors;
}

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[char]);
}

function dateText(value, weekday = false) {
  if (!value) return "……………………";
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return "……………………";
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric", ...(weekday ? { weekday: "long" } : {}) }).format(date);
}

export function buildLetterHtml(type, form, draft = true) {
  const template = LETTER_TYPES.find((item) => item.id === type);
  if (!template) throw new Error("Template surat tidak tersedia.");
  const v = (key) => escapeHtml(form[key] || "……………………");
  const field = (label, value) => `<div class="field"><span>${escapeHtml(label)}</span><span>:</span><span>${value}</span></div>`;
  const identity = () => `<div class="fields">${field("Nama", v("namaSiswa"))}${field("NIS / NISN", v("nisn"))}${field("Kelas / Jurusan", v("kelas"))}</div>`;

  const signature = (role, name, nip) => `<section class="signature"><div>${role}</div><div class="sign-space"></div><strong>${v(name)}</strong>${nip ? `<div>NIP. ${escapeHtml(form[nip] || "……………………")}</div>` : ""}</section>`;
  const header = `<header class="letterhead"><strong>LAYANAN BIMBINGAN DAN KONSELING</strong></header>`;
  let body = "";
  if (type === "panggilan") body = `${header}<div class="fields">${field("Nomor", v("nomorSurat"))}${field("Lampiran", "—")}${field("Perihal", `<strong>Undangan Konsultasi (${v("tahap")})</strong>`)}</div>
    <p>Dengan hormat, demi kepentingan putra/putri Bapak/Ibu/Wali di bawah ini:</p>${identity()}
    <p>Kami mohon Bapak/Ibu/Wali memenuhi undangan di sekolah pada:</p><div class="fields">${field("Hari / tanggal", dateText(form.tanggalPertemuan, true))}${field("Waktu", `${v("waktu")} WITA`)}${field("Tempat", v("tempat"))}${field("Konsultasi pada guru", v("namaGuru"))}</div>
    <p>Diharapkan Bapak/Ibu/Wali memenuhi panggilan Guru Bimbingan Konseling atas koordinasi dengan wali kelas, guna menyelesaikan masalah yang dihadapi anak kita bersama.</p>
    <p>Demikian pemberitahuan ini kami sampaikan. Atas perhatian dan kerja sama Bapak/Ibu/Wali demi kepentingan anak kita di masa mendatang, kami ucapkan terima kasih.</p>
    <div class="signatures">${signature("Mengetahui,<br>Kepala Sekolah", "namaKepala", "nipKepala")}${signature(`${dateText(form.tanggalSurat)}<br>Guru Bimbingan Konseling`, "namaGuru", "nipGuru")}</div>
    <section class="receipt"><div class="cut">POTONG DI SINI</div><h2>TANDA TERIMA KONSULTASI</h2><p>Kepada Yth. Kepala Sekolah<br>Cq. Guru Bimbingan Konseling</p><p>Dengan hormat, selaku orang tua/wali siswa:</p>${identity()}<p>Menerima dengan baik dan bersedia memenuhi undangan ini untuk datang ke sekolah. Atas perhatian dan kerja sama yang baik, kami ucapkan terima kasih.</p><div class="right-sign">${signature(`${dateText(form.tanggalSurat)}<br>Hormat kami,<br>Orang tua / Wali siswa`, "namaOrangTua")}</div></section>`;
  if (type === "wajib_lapor") {
    const count = Math.max(1, Math.min(20, Number(form.jumlahBaris) || 20));
    body = `<h1>KETERANGAN WAJIB LAPOR</h1>${identity()}<table class="attendance"><thead><tr><th>No.</th><th>Tanggal</th><th>Jam datang</th><th>Jam pulang</th><th>Paraf</th><th>Keterangan</th></tr></thead><tbody>${Array.from({ length: count }, (_, i) => `<tr><td>${i + 1}</td><td></td><td></td><td></td><td></td><td></td></tr>`).join("")}</tbody></table>`;
  }
  if (type === "pengunduran") body = `<h1>SURAT PENGUNDURAN DIRI</h1><p>Dengan hormat,<br>Yang bertanda tangan di bawah ini:</p><div class="fields">${field("Nama", v("namaOrangTua"))}${field("Pekerjaan", v("pekerjaanOrangTua"))}${field("Alamat", v("alamatOrangTua"))}</div><p>Selaku orang tua/wali siswa di bawah ini:</p>${identity()}<p>Dengan ini mengajukan permohonan pengunduran diri anak saya dari sekolah dengan alasan:</p><p class="multiline">${v("alasan")}</p><p>Demikian surat pengunduran diri ini saya buat dengan sesungguhnya dan dapat dipergunakan sebagaimana mestinya. Atas perhatiannya, saya ucapkan terima kasih.</p><div class="right-sign">${signature(`${dateText(form.tanggalSurat)}<br>Orang tua / Wali siswa`, "namaOrangTua")}</div>`;
  if (type === "pengembalian") body = `${header}<h1>BERITA ACARA</h1><p class="center">Nomor: ${v("nomorSurat")}</p><p>Berdasarkan keputusan rapat dewan guru pada ${dateText(form.tanggalRapat, true)}, telah dibahas penanganan pelanggaran tata tertib peserta didik berikut:</p>${identity()}<p>Adapun pelanggaran tata tertib yang telah diverifikasi adalah:</p><p class="multiline">${v("pelanggaran")}</p><p>Keputusan sekolah:</p><p class="multiline">${v("keputusan")}</p><p>Demikian berita acara ini dibuat dan dipergunakan sebagaimana mestinya.</p><div class="right-sign">${signature(`${dateText(form.tanggalSurat)}<br>Mengetahui,<br>Wakasek Kesiswaan`, "namaWakasek", "nipWakasek")}</div>`;
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>${escapeHtml(template.label)} — ${v("namaSiswa")}</title><style>
    @page { size: ${template.paper} portrait; margin: 16mm 20mm; }
    * { box-sizing: border-box; } body { margin:0; background:#eceff3; color:#111; font:12pt/1.35 "Times New Roman",serif; }
    .sheet { width:${type === "panggilan" ? "215.9mm" : "210mm"}; min-height:${type === "panggilan" ? "355.6mm" : "297mm"}; padding:16mm 20mm; margin:16px auto; background:white; }
    h1,h2 { font-size:14pt; text-align:center; margin:0 0 6mm; } h2 { font-size:13pt; } p { margin:4mm 0; text-align:justify; overflow-wrap:anywhere; }
    .center{text-align:center}.multiline{white-space:pre-wrap}.letterhead{text-align:center;border-bottom:3px double #111;padding-bottom:3mm;margin-bottom:5mm;font-size:12pt;break-inside:avoid}
    .letterhead img{display:block;width:14mm;height:16mm;object-fit:contain;margin:0 auto 2mm}.letterhead strong{display:block;font-size:13pt}.letterhead small{display:block;font-size:10pt;line-height:1.2}
    .fields{margin:3mm 0}.field{display:grid;grid-template-columns:40mm 4mm 1fr;gap:1mm;break-inside:avoid}.field span:last-child{overflow-wrap:anywhere;white-space:pre-wrap}
    .signatures{display:grid;grid-template-columns:1fr 1fr;gap:15mm;margin-top:6mm;break-inside:avoid}.sign-space{height:17mm}.signature strong{font-weight:normal;text-decoration:underline;overflow-wrap:anywhere}.right-sign{margin:7mm 0 0 53%;break-inside:avoid}
    .signature .ttd{display:block;height:15mm;margin:2mm auto;max-width:45mm;object-fit:contain}
    .cut{text-align:center;border-top:1px dashed #555;padding-top:2mm;font:8pt Arial,sans-serif;margin:5mm 0}.receipt{break-inside:avoid;font-size:11pt}.receipt p{margin:3mm 0}.receipt .sign-space{height:13mm}
    .attendance{width:100%;border-collapse:collapse;margin-top:5mm;font:10pt Arial,sans-serif;table-layout:fixed}.attendance th,.attendance td{border:1px solid #111;padding:2mm;text-align:center}.attendance th:first-child{width:10mm}.attendance td{height:8mm}.attendance th:last-child{width:34mm}thead{display:table-header-group}tr{break-inside:avoid}
    .draft{font:9pt Arial,sans-serif;letter-spacing:1px;color:#777;text-align:right;margin-bottom:3mm}
    @media print {body{background:white}.sheet{width:auto;min-height:0;padding:0;margin:0}.draft{display:none}}
  </style></head><body><article class="sheet">${draft ? '<div class="draft">PRATINJAU • BELUM DITANDATANGANI</div>' : ""}${body}</article></body></html>`;
}
