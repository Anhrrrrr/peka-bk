import { collection, doc, getDocFromServer, getDocsFromServer, query, where, runTransaction, serverTimestamp } from 'firebase/firestore';
import { buildAnnualReport, includeReportRecord, validateReportForm, NARRATIVE_FIELDS } from './annualReportModel.js';
const sources = { students: 'students', cases: 'cases', lateness: 'lateness_records', sessions: 'counseling_sessions', requests: 'counseling_requests', reports: 'violation_reports', letters: 'student_letters', assessments: 'assessment_rooms' };
const bytes = value => new TextEncoder().encode(JSON.stringify(value)).length;
const FORM_KEYS = ['year','start','end','school','author','authorNip','principal','principalNip','place','issueDate',...Object.keys(NARRATIVE_FIELDS)];
export const cleanReportForm = form => Object.fromEntries(FORM_KEYS.map(key => [key,String(form[key] || '').trim()]));
export function appendixChunks(rows) {
  const chunks = []; let current = []; let size = 2;
  for (const row of rows) {
    const rowSize = bytes(row) + 1;
    if (rowSize > 400000) throw new Error('Satu baris lampiran terlalu besar. Periksa data sumber.');
    if (current.length >= 200 || size + rowSize > 400000) { chunks.push(current); current = []; size = 2; }
    current.push(row); size += rowSize;
  }
  if (current.length) chunks.push(current);
  if (chunks.length > 400 || chunks.reduce((n,rows) => n + bytes(rows),0) > 8000000) throw new Error('Lampiran terlalu besar untuk satu arsip. Persempit periode laporan.');
  return chunks;
}
export function annualReportRepository(db, currentUid) {
  const uid = () => { const value = currentUid(); if (!value) throw new Error('Silakan masuk kembali.'); return value; };
  const draftRef = year => doc(db, 'annual_report_drafts', year.split('/')[0]);
  return {
    async loadSource(form) {
      uid();
      const entries = await Promise.all(Object.entries(sources).map(async ([key,path]) => {
        const snapshot = await getDocsFromServer(collection(db,path));
        return [key,snapshot.docs.map(d => ({ ...d.data(), id: d.id }))];
      }));
      const source = Object.fromEntries(entries);
      source.activeYear = (await getDocFromServer(doc(db,'school_settings','academic_year'))).data()?.activeYear || '';
      source.assessments = source.assessments.filter(room => includeReportRecord(room,'assessments',form));
      // Limit concurrent room reads to avoid a request burst on large archives.
      for (let offset = 0; offset < source.assessments.length; offset += 4) await Promise.all(source.assessments.slice(offset,offset+4).map(async room => {
        const responses = await getDocsFromServer(collection(db,'assessment_rooms',room.id,'responses'));
        room.responses = responses.docs.map(d => ({ ...d.data(), id: d.id }));
      }));
      return source;
    },
    async loadDraft(year) {
      uid(); const snap = await getDocFromServer(draftRef(year));
      return snap.exists() ? snap.data() : null;
    },
    async saveDraft(form, expectedRevision = 0) {
      const author = uid(); const cleaned = cleanReportForm(form);
      const errors = validateReportForm(cleaned); if (errors.length) throw new Error(errors[0]);
      return runTransaction(db, async tx => {
        const ref = draftRef(cleaned.year); const current = await tx.get(ref);
        const revision = current.data()?.revision || 0;
        if (revision !== expectedRevision) throw new Error('Draf laporan diubah pengguna lain. Muat ulang draf sebelum menyimpan.');
        tx.set(ref,{ schemaVersion: 1, form: cleaned, revision: revision + 1, diperbaruiPada: serverTimestamp(), diperbaruiOleh: author });
        return revision + 1;
      });
    },
    async generate(form) {
      const source = await this.loadSource(form);
      return buildAnnualReport(source, cleanReportForm(form));
    },
    async list(year) {
      uid(); const snap = await getDocsFromServer(query(collection(db,'annual_bk_reports'),where('year','==',year)));
      return snap.docs.map(d => ({ ...d.data(), id: d.id })).sort((a,b) => b.version - a.version);
    },
    async publish(form, preview) {
      const author = uid(); const cleaned = cleanReportForm(form);
      const errors = validateReportForm(cleaned,true); if (errors.length) throw new Error(errors[0]);
      if (!preview?.main || ['year','start','end'].some(key => preview.main[key] !== cleaned[key])) throw new Error('Buat ulang rekap untuk periode yang dipilih.');
      if (Date.now() - preview.main.generatedAt > 30 * 60 * 1000) throw new Error('Rekap lebih dari 30 menit. Muat ulang data sebelum menerbitkan.');
      if (bytes(preview.main) + bytes(cleaned) > 800000) throw new Error('Isi laporan utama terlalu besar untuk satu arsip. Persempit periode.');
      const chunks = appendixChunks(preview.annex);
      const ref = doc(collection(db,'annual_bk_reports'));
      const sequence = doc(db,'annual_report_sequences',cleaned.year.split('/')[0]);
      for (let attempt = 0; attempt < 4; attempt++) {
        let baselineVersion = 0;
        try {
          const version = await runTransaction(db, async tx => {
            const current = await tx.get(sequence);
            baselineVersion = current.data()?.version || 0;
            const version = baselineVersion + 1;
            tx.set(sequence,{ year: cleaned.year, version, lastReportId: ref.id });
            tx.set(ref,{ schemaVersion: 1, year: cleaned.year, version, form: cleaned, snapshot: preview.main, appendixChunks: chunks.length, appendixRows: preview.annex.length, publishedBy: author, publishedAt: serverTimestamp() });
            chunks.forEach((rows,index) => tx.set(doc(ref,'appendix',String(index).padStart(4,'0')),{ index, rows }));
            return version;
          });
          return { id: ref.id, version };
        } catch (error) {
          // A concurrent release can make rules reject a stale sequence before
          // the SDK sees its write conflict. Retry only after verifying a change.
          if (error.code !== 'permission-denied' || attempt === 3) throw error;
          const latest = await getDocFromServer(sequence);
          if ((latest.data()?.version || 0) === baselineVersion) throw error;
        }
      }
    },
    async loadArchive(id, withAppendix = false) {
      uid(); const ref = doc(db,'annual_bk_reports',id); const snap = await getDocFromServer(ref);
      if (!snap.exists()) throw new Error('Arsip laporan tidak ditemukan.');
      const archive = { ...snap.data(), id: snap.id };
      let annex = [];
      if (withAppendix) {
        const chunks = await getDocsFromServer(collection(ref,'appendix'));
        if (chunks.size !== archive.appendixChunks) throw new Error('Lampiran arsip tidak lengkap.');
        annex = chunks.docs.map(d => d.data()).sort((a,b) => a.index-b.index).flatMap(c => c.rows);
        if (annex.length !== archive.appendixRows) throw new Error('Jumlah baris lampiran arsip tidak cocok.');
      }
      return { archive, main: archive.snapshot, annex };
    },
  };
}
