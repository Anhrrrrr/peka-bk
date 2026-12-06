import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAnnualReport, defaultReportForm, validateReportForm, witaDate } from '../src/lib/annualReportModel.js';
import { appendixChunks } from '../src/lib/annualReportStore.js';
import { createAnnualWorkbook, reportFilename } from '../src/lib/annualReportExport.js';
import { reportFixture } from './fixtures/annualReportData.js';

test('annual report follows occurrence dates, historical classes, and yearly points', () => {
  const {source,form,now}=reportFixture(); const {main,annex}=buildAnnualReport(source,form,now);
  assert.equal(main.summary.students,2); assert.equal(main.summary.classes,2);
  assert.equal(main.summary.cases,2); assert.equal(main.summary.caseStudents,1); assert.equal(main.summary.annualPoints,15);
  assert.equal(main.breakdowns.caseClass[0].label,'X-A');
  assert.equal(main.summary.letters,1); assert.equal(main.summary.sessions,1); assert.equal(main.summary.completedSessions,1);
  assert.equal(main.inProgress,false); assert.equal(main.monthly.length,12);
  assert.equal(source.students[0].poinPelanggaran,999); assert.equal(annex.find(r=>r.kind==='Pelanggaran').kelas,'X-A');
});
test('converted wali report is a separate workflow metric and never an extra case', () => {
  const {source,form,now}=reportFixture(); const {main}=buildAnnualReport(source,form,now);
  assert.equal(main.summary.cases,2); assert.equal(main.summary.reports,1); assert.equal(main.summary.processedReports,1); assert.equal(main.summary.pendingReports,0);
});
test('duplicate daily lateness records do not inflate main or appendix', () => {
  const {source,form,now}=reportFixture();const {main,annex}=buildAnnualReport(source,form,now);
  assert.equal(main.summary.lateness,2); assert.equal(main.summary.lateStudents,1); assert.equal(main.summary.repeatedLateStudents,1);
  assert.equal(annex.filter(r=>r.kind==='Keterlambatan').length,2);
  assert.equal(main.monthly.find(m=>m.month==='2025-09').lateness,2);
});
test('main and restricted appendix omit confidential raw records and answers', () => {
  const {source,form,now}=reportFixture(); const result=buildAnnualReport(source,form,now);
  assert.doesNotMatch(JSON.stringify(result),/SECRET|kronologi|catatanDetail|jawaban|ceritaSingkat|nomorTelepon/);
  assert.doesNotMatch(JSON.stringify(result.main),/"Ani"|"Budi"|10001/);
  assert.ok(result.annex.some(r=>r.name==='Ani'));
});
test('only valid participant-matched assessment responses contribute to per-instrument results', () => {
  const {source,form,now}=reportFixture();source.assessments[0].responses.push({nisn:'99999',namaSiswa:'Penyusup',kelas:'X-A',jawaban:{q1:'ya'}});
  const {main}=buildAnnualReport(source,form,now);
  assert.equal(main.summary.responses,1);assert.equal(main.assessments[0].domains[0].percent,100);
  assert.ok(main.warnings.some(s=>s.includes('respons asesmen tidak valid')));
});
test('legacy records use WITA dates; unknown dates and conflicting year labels are disclosed', () => {
  assert.equal(witaDate(new Date('2026-06-30T16:01:00Z')),'2026-07-01');
  const {source,form,now}=reportFixture();source.cases.push({id:'missing'}, {id:'label-only',tahunAjaran:form.year,poin:3}, {id:'tag-conflict',tahunAjaran:'2026/2027',tanggal:'2025-10-10',poin:2});
  const {main}=buildAnnualReport(source,form,now);
  assert.equal(main.summary.annualPoints,20); assert.ok(main.warnings.some(s=>s.includes('tanpa tanggal dan tahun')));assert.ok(main.warnings.some(s=>s.includes('label tahun berbeda')));
});
test('current unassigned roster is disclosed and never projected into a past school year', () => {
  const form=defaultReportForm('2026/2027'); const source={students:[{id:'a',nama:'Aktif',kelas:'X-A',status:'aktif'},{id:'b',nama:'Calon',kelas:'X-A',status:'pendaftaran'}]};
  const current=buildAnnualReport(source,form,new Date('2026-10-15T00:00:00Z'));
  assert.equal(current.main.summary.students,1);assert.equal(current.main.inProgress,true);assert.ok(current.main.warnings.some(s=>s.includes('belum memiliki riwayat')));
  assert.equal(buildAnnualReport(source,defaultReportForm('2025/2026'),new Date('2026-10-15T00:00:00Z')).main.summary.students,0);
});
test('report validation rejects bad dates and incomplete publication metadata', () => {
  const form=defaultReportForm('2025/2026');assert.ok(validateReportForm(form,true).length);
  assert.ok(validateReportForm({...form,start:'2025-02-30'}).length);
  assert.ok(validateReportForm({...form,start:'2027-07-01'}).length);
  const fixture=reportFixture();assert.deepEqual(validateReportForm(fixture.form,true),[]);
});
test('appendix chunks respect count and byte limits without dropping rows', () => {
  const rows=Array.from({length:401},(_,i)=>({name:`Siswa ${i}`}));
  assert.deepEqual(appendixChunks(rows).map(c=>c.length),[200,200,1]);assert.equal(appendixChunks(rows).flat().length,401);
  assert.throws(()=>appendixChunks([{name:'x'.repeat(500000)}]),/terlalu besar/);
});
test('workbook main is aggregate-only and appendix export requires an explicit mode', () => {
  const {source,form,now}=reportFixture(); const {main,annex}=buildAnnualReport(source,form,now);
  const sheets=createAnnualWorkbook(main,form);
  assert.doesNotMatch(JSON.stringify(sheets),/SECRET|"Ani"|10001/);
  const limited=createAnnualWorkbook(main,form,{annex:true,rows:annex});
  assert.equal(limited.length,1);assert.ok(JSON.stringify(limited).includes('Ani'));
  const formula=JSON.parse(JSON.stringify(annex));formula[0].name='=HYPERLINK("bad")';
  assert.equal(createAnnualWorkbook(main,form,{annex:true,rows:formula})[0].data[1][3].type,String);
  assert.match(reportFilename(main,{},'pdf'),/DRAF\.pdf$/);
  assert.match(reportFilename(main,{archive:{version:2}},'pdf'),/v2\.pdf$/);
});
