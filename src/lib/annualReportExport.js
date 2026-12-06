import { SUMMARY_LABELS, BREAKDOWN_LABELS, NARRATIVE_FIELDS, REPORT_GROUPS, witaDate } from './annualReportModel.js';
const safe = value => String(value ?? '').replace(/[–—‑]/g, '-').replace(/→/g, '->').replace(/•/g, '-');
export function reportFilename(main, { archive, annex = false } = {}, extension) {
  return `${annex ? 'LAMPIRAN-TERBATAS' : 'Laporan-BK'}-${main.year.replace('/', '-')}-${archive ? `v${archive.version}` : 'DRAF'}.${extension}`;
}
export async function createAnnualReportPdf(main, form, { archive, annex = false, rows = [] } = {}) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  let y = 25;
  function space(height = 20) { if (y + height > 272) { pdf.addPage(); y = 25; } }
  function title(text) { space(25); pdf.setFont('helvetica','bold'); pdf.setFontSize(12); pdf.setTextColor(11,30,61); const lines = pdf.splitTextToSize(safe(text),178); lines.forEach(line => { space(7); pdf.text(line,16,y); y += 6; }); y += 2; }
  function paragraph(text) {
    const lines = pdf.splitTextToSize(safe(text || '-'), 178);
    pdf.setFont('helvetica','normal'); pdf.setFontSize(10); pdf.setTextColor(45,52,64);
    lines.forEach(line => { space(6); pdf.text(line,16,y); y += 5; }); y += 3;
  }
  function table(headers, body) {
    space(22);
    autoTable(pdf, { startY: y, head: [headers.map(safe)], body: body.length ? body.map(row => row.map(safe)) : [['Tidak ada data', ...headers.slice(1).map(() => '-')]], margin: { left:16,right:16,top:25,bottom:22 }, styles: { font:'helvetica',fontSize:8.5,cellPadding:2,overflow:'linebreak',textColor:[45,52,64] }, headStyles:{fillColor:[11,30,61],textColor:255,fontStyle:'bold'},alternateRowStyles:{fillColor:[246,248,250]}, rowPageBreak:'avoid' });
    y = pdf.lastAutoTable.finalY + 9;
  }
  title(annex ? 'LAMPIRAN TERBATAS - LAPORAN BK' : 'LAPORAN TAHUNAN LAYANAN BK');
  paragraph(`${form.school}\nTahun ajaran ${main.year} | Periode ${main.start} s.d. ${main.end}`);
  paragraph(`${archive ? `Arsip versi ${archive.version}` : 'DRAF - belum diterbitkan'}${main.inProgress ? ' | Rekap sementara: periode belum berakhir saat data dimuat' : ''}\nData dimuat: ${new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Makassar',dateStyle:'medium',timeStyle:'short'}).format(new Date(main.generatedAt))} WITA`);
  if (annex) {
    paragraph('Akses terbatas Guru BK. Memuat identitas dan pencatatan ringkas, tanpa kronologi, catatan rahasia konseling, kontak, atau jawaban asesmen. Distribusikan sesuai kebutuhan penerima.');
    table(['Jenis','Tanggal','Nama siswa','Kelas saat dicatat','Kategori / jenis','Status','Poin tahun'],rows.map(r => [r.kind,r.date || '-',r.name || '-',r.kelas || '-',r.category || '-',r.status || '-',r.points]));
  } else {
    table(['Identitas','Keterangan'],[['Penyusun',form.author],['NIP penyusun',form.authorNip || '-'],['Kepala sekolah',form.principal || '-'],['NIP kepala sekolah',form.principalNip || '-'],['Tanggal penerbitan',form.issueDate]]);
    title('1. Ringkasan kegiatan');
    const primary = ['students','classes','cases','caseStudents','annualPoints','lateness','lateStudents','sessions','completedSessions','assessments','responses','letters','reports'];
    table(['Indikator','Jumlah'], primary.map(key => [SUMMARY_LABELS[key],main.summary[key]]));
    pdf.addPage(); y = 25;
    title('2. Perkembangan bulanan');
    table(['Bulan','Kasus','Terlambat','Konseling','Pengajuan','Wali kelas','Surat','Asesmen'],main.monthly.map(m => [m.month,m.cases,m.lateness,m.sessions,m.requests,m.reports,m.letters,m.assessments]));
    title('3. Rekap bidang pencatatan');
    for (const [key, rows] of Object.entries(main.breakdowns)) {
      title(BREAKDOWN_LABELS[key]);
      const points = key.startsWith('case');
      table(points ? ['Kelompok','Kejadian','Siswa terkait','Poin tahun ini'] : ['Kelompok','Catatan','Siswa terkait'],rows.map(r => points ? [r.label,r.count,r.students,r.points] : [r.label,r.count,r.students]));
    }
    title('4. Pelaksanaan dan hasil asesmen');
    paragraph('Peserta dan respons dijumlahkan per pelaksanaan. Persentase hanya dibandingkan dalam instrumen yang sama; sosiometri tidak digabungkan dengan skor kebutuhan.');
    for (const room of main.assessments) {
      title(room.title);
      paragraph(`${room.instrument} | ${room.kelas}\n${room.date || 'Tanpa tanggal'} | ${room.responses}/${room.participants} respons valid | ${room.status}`);
      if (room.domains.length) table(['Bidang','Rata-rata kebutuhan (%)'],room.domains.map(d => [d.name,d.percent]));
    }
    if (!main.assessments.length) paragraph('Belum ada pelaksanaan asesmen pada periode ini.');
    title('5. Status penanganan');
    table(['Indikator','Jumlah'], ['openCases','scheduledSessions','completedSessions','requests','processedReports','pendingReports','repeatedLateStudents'].map(key => [SUMMARY_LABELS[key],main.summary[key]]));
    pdf.addPage(); y = 25;
    title('6. Evaluasi dan rencana tindak lanjut');
    for (const [key,caption] of Object.entries(NARRATIVE_FIELDS)) { title(caption); paragraph(form[key] || 'Belum diisi.'); }
    title('7. Catatan data dan metode');
    main.warnings.forEach(note => paragraph(`Catatan: ${note}`));
    main.methodology.forEach(note => paragraph(note));
    pdf.setFont('helvetica','normal'); pdf.setFontSize(10);
    const signRows = Math.max(pdf.splitTextToSize(safe(form.principal || '................................'),76).length,pdf.splitTextToSize(safe(form.author || '................................'),76).length);
    const locationRows = pdf.splitTextToSize(`${safe(form.place)}, ${safe(form.issueDate)}`,76).length;
    space(56 + signRows * 5 + locationRows * 5); title('Pengesahan');
    pdf.setFont('helvetica','normal'); pdf.setFontSize(10); pdf.setTextColor(45,52,64);
    pdf.text('Mengetahui,',16,y); const location = pdf.splitTextToSize(`${safe(form.place)}, ${safe(form.issueDate)}`,76); pdf.text(location,116,y); y += Math.max(1,location.length) * 5;
    pdf.text('Kepala Sekolah',16,y); pdf.text('Guru Bimbingan Konseling',116,y); y += 28;
    pdf.setFont('helvetica','bold');
    const left = pdf.splitTextToSize(safe(form.principal || '................................'),76);
    const right = pdf.splitTextToSize(safe(form.author || '................................'),76);
    pdf.text(left,16,y); pdf.text(right,116,y); y += Math.max(left.length,right.length)*5;
    pdf.setFont('helvetica','normal'); pdf.text(`NIP. ${safe(form.principalNip || '........................')}`,16,y); pdf.text(`NIP. ${safe(form.authorNip || '........................')}`,116,y);
  }
  const total = pdf.getNumberOfPages();
  for (let page=1;page<=total;page++) {
    pdf.setPage(page); pdf.setFont('helvetica','bold'); pdf.setFontSize(8); pdf.setTextColor(11,30,61);
    pdf.text(`PEKA | ${annex ? 'LAMPIRAN TERBATAS' : 'LAYANAN BIMBINGAN KONSELING'}`,16,12);
    pdf.setDrawColor(220,225,232); pdf.line(16,16,194,16); pdf.line(16,281,194,281);
    pdf.setFont('helvetica','normal'); pdf.setFontSize(8); pdf.setTextColor(100,110,125);
    pdf.text(`${main.year} | ${archive ? `Versi ${archive.version}` : 'DRAF'}${main.inProgress ? ' | Rekap sementara' : ''}`,16,287);
    pdf.text(`Halaman ${page} / ${total}`,194,287,{align:'right'});
  }
  return pdf;
}
export async function exportAnnualPdf(main,form,options = {}) {
  const pdf = await createAnnualReportPdf(main,form,options);
  return { blob: pdf.output('blob'), name: reportFilename(main,options,'pdf') };
}
function sheet(name, headers, rows) {
  return { sheet:name.slice(0,31), columns:headers.map((_,index) => ({width: index === 0 ? 35 : 25})), data:[headers.map(value => ({value,type:String,fontWeight:'bold',backgroundColor:'#0B1E3D',color:'#FFFFFF'})),...rows.map(row => row.map(value => ({value:value ?? '',type:typeof value === 'number' ? Number : String,wrap:true})))], stickyRowsCount:1 };
}
export function createAnnualWorkbook(main,form,{archive,annex = false,rows = []} = {}) {
  if (annex) return [sheet('Lampiran terbatas',['Jenis','Tanggal','ID siswa','Nama','Kelas saat dicatat','Kategori / jenis','Status','Poin tahun'],rows.map(r => [r.kind,r.date,r.studentId,r.name,r.kelas,r.category,r.status,r.points]))];
  return [
    sheet('Ringkasan',['Indikator','Nilai'],[['Sekolah',form.school],['Tahun ajaran',main.year],['Periode mulai',main.start],['Periode akhir',main.end],['Status',`${archive ? `Terbit v${archive.version}` : 'DRAF'}${main.inProgress ? ' - rekap sementara' : ''}`],['Data dimuat (WITA)',witaDate(main.generatedAt)],['Penyusun',form.author],['NIP penyusun',form.authorNip],['Kepala sekolah',form.principal],['NIP kepala sekolah',form.principalNip],['Tanggal penerbitan',form.issueDate],...Object.entries(SUMMARY_LABELS).map(([key,caption]) => [caption,main.summary[key]])]),
    sheet('Bulanan',['Bulan',...Object.values(REPORT_GROUPS),'Asesmen'],main.monthly.map(m => [m.month,...Object.keys(REPORT_GROUPS).map(key => m[key]),m.assessments])),
    ...Object.entries(main.breakdowns).map(([key,rows]) => sheet(BREAKDOWN_LABELS[key],['Kelompok','Catatan','Siswa terkait','Poin tahun'],rows.map(r => [r.label,r.count,r.students,key.startsWith('case') ? r.points : '']))),
    sheet('Asesmen',['Pelaksanaan','Instrumen','Kelas','Tanggal','Peserta','Respons valid','Status','Ringkasan bidang'],main.assessments.map(r => [r.title,r.instrument,r.kelas,r.date,r.participants,r.responses,r.status,r.domains.map(d => `${d.name}: ${d.percent}%`).join('; ')])),
    sheet('Evaluasi',['Bagian','Uraian'],Object.entries(NARRATIVE_FIELDS).map(([key,caption]) => [caption,form[key]])),
    sheet('Metode dan catatan',['Jenis','Keterangan'],[...main.warnings.map(note => ['Catatan data',note]),...main.methodology.map(note => ['Metode',note])]),
  ];
}
export async function exportAnnualExcel(main,form,options = {}) {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const blob = await writeXlsxFile(createAnnualWorkbook(main,form,options),{fontFamily:'Arial',fontSize:11}).toBlob();
  return { blob, name: reportFilename(main,options,'xlsx') };
}
