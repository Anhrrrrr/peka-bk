import { defaultReportForm } from '../../src/lib/annualReportModel.js';
export function reportFixture() {
  const form = { ...defaultReportForm('2025/2026','Guru BK Contoh'), principal: 'Kepala Sekolah Contoh', issueDate: '2026-10-15', permasalahan: 'Kedisiplinan dan kehadiran memerlukan perhatian.', layanan: 'Konseling individu dan koordinasi wali kelas.', hasil: 'Pemantauan dan komunikasi dilaksanakan secara berkala.', kendala: 'Data historis beberapa siswa masih perlu dilengkapi.', rencana: 'Melaksanakan pemantauan rutin dan evaluasi bulanan.' };
  const source = {
    activeYear: '2026/2027',
    students: [{id:'a',nama:'Ani',nisn:'10001',kelas:'XI-A',tahunAjaran:'2026/2027',status:'aktif',poinPelanggaran:999,riwayatKelas:{'2025/2026':{kelas:'X-A',hasil:'naik'}}},{id:'b',nama:'Budi',nisn:'10002',kelas:'XII-B',status:'lulus',tahunAjaran:'2025/2026',riwayatKelas:{'2025/2026':{kelas:'XII-B',hasil:'lulus'}}}],
    cases:[{id:'c1',studentId:'a',namaSiswa:'Ani',kelas:'X-A',tanggal:'2025-09-10',poin:10,kategori:'Kedisiplinan',status:'tercatat',sumberLaporanId:'v1',kronologi:'SECRET CHRONOLOGY',tindakLanjut:'SECRET FOLLOWUP'},{id:'c2',studentId:'a',namaSiswa:'Ani',kelas:'X-A',tanggal:'2026-06-30',poin:5,kategori:'Kehadiran',status:'selesai'},{id:'future',studentId:'a',namaSiswa:'Ani',kelas:'XI-A',tanggal:'2026-07-01',poin:100,kategori:'Kehadiran'}],
    lateness:[{id:'l1',studentId:'a',namaSiswa:'Ani',kelas:'X-A',tanggal:'2025-09-10'},{id:'duplicate',studentId:'a',namaSiswa:'Ani',kelas:'X-A',tanggal:'2025-09-10'},{id:'l2',studentId:'a',namaSiswa:'Ani',kelas:'X-A',tanggal:'2025-09-11'}],
    sessions:[{id:'s1',studentId:'b',namaSiswa:'Budi',kelas:'XII-B',tanggal:'2026-01-10',jenisLayanan:'Konseling individual',status:'selesai',topik:'SECRET TOPIC',catatanDetail:'SECRET COUNSELING',nomorTelepon:'SECRET CONTACT'}],
    requests:[{id:'q1',nama:'Ani',nisn:'10001',kelas:'X-A',dibuatPada:new Date('2025-09-01T01:00:00Z'),status:'dijadwalkan',ceritaSingkat:'SECRET REQUEST'}],
    reports:[{id:'v1',studentId:'a',namaSiswa:'Ani',kelas:'X-A',tanggal:'2025-09-10',kategori:'Kedisiplinan',status:'dikirim',kronologi:'SECRET REPORT'}],
    letters:[{id:'letter',studentId:'a',namaSiswa:'Ani',kelas:'X-A',type:'panggilan',form:{tanggalSurat:'2025-10-10',alasan:'SECRET LETTER'},dibuatPada:new Date('2026-08-01T01:00:00Z')}],
    assessments:[{id:'room1',judul:'AKPD kelas X',kelas:'X-A',dibuatPada:new Date('2025-08-01T01:00:00Z'),jumlahPeserta:1,status:'ditutup',answerConfig:{type:'yes_no'},questions:[{id:'q1',text:'Pertanyaan',domain:'belajar'}],participants:[{studentId:'a',nama:'Ani',nisn:'10001',kelas:'X-A'}],responses:[{studentId:'10001',nisn:'10001',namaSiswa:'Ani',kelas:'X-A',dibuatPada:new Date('2025-08-02T01:00:00Z'),jawaban:{q1:'ya'},analysis:{secret:'SECRET ANSWER'}}]}],
  };
  return {source,form,now:new Date('2026-10-15T00:00:00Z')};
}
