import test, { beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDocFromServer, updateDoc, deleteDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { annualReportRepository } from '../src/lib/annualReportStore.js';
import { reportFixture } from './fixtures/annualReportData.js';
assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8089','Requires local demo emulator, never production.');
const require=createRequire(new URL('../functions/package.json',import.meta.url));
const {initializeApp,deleteApp}=require('firebase-admin/app');
const {getFirestore}=require('firebase-admin/firestore');
const admin=initializeApp({projectId:'demo-peka'},'annual-report-test');const db=getFirestore(admin);
const environment=await initializeTestEnvironment({projectId:'demo-peka',firestore:{host:'127.0.0.1',port:8089,rules:readFileSync(new URL('../firestore.rules',import.meta.url),'utf8')}});
const web=environment.authenticatedContext('bk').firestore();
const repository=annualReportRepository(web,()=> 'bk');
beforeEach(async()=>{
 await environment.clearFirestore(); const fixture=reportFixture(); const batch=db.batch();
 batch.set(db.doc('users/bk'),{role:'guru_bk',aktif:true});batch.set(db.doc('users/bk2'),{role:'guru_bk',aktif:true});batch.set(db.doc('users/wali'),{role:'wali_kelas',aktif:true,kelasAmpu:'X-A'});batch.set(db.doc('users/off'),{role:'guru_bk',aktif:false});
 batch.set(db.doc('school_settings/academic_year'),{activeYear:'2026/2027',draftYear:'',rosterVersion:1});
 const paths={students:'students',cases:'cases',lateness:'lateness_records',sessions:'counseling_sessions',requests:'counseling_requests',reports:'violation_reports',letters:'student_letters'};
 Object.entries(paths).forEach(([key,path])=>fixture.source[key].forEach(({id,...row})=>batch.set(db.doc(`${path}/${id}`),row)));
 fixture.source.assessments.forEach(({id,responses,...room})=>{batch.set(db.doc(`assessment_rooms/${id}`),room);responses.forEach((r,i)=>batch.set(db.doc(`assessment_rooms/${id}/responses/${i}`),r));});
 await batch.commit();
});
after(async()=>{await environment.cleanup();await deleteApp(admin);});

test('publication stores a sanitized immutable report plus restricted appendix; old archives survive source changes',async()=>{
 const {form}=reportFixture();const preview=await repository.generate(form);
 assert.equal(preview.main.summary.annualPoints,15);
 const first=await repository.publish(form,preview);assert.equal(first.version,1);
 await db.doc('cases/c1').update({poin:200});
 const old=await repository.loadArchive(first.id,true);
 assert.equal(old.main.summary.annualPoints,15);assert.equal(old.annex.length,old.archive.appendixRows);
 assert.doesNotMatch(JSON.stringify(old),/SECRET CHRONOLOGY|SECRET COUNSELING|SECRET ANSWER|SECRET CONTACT/);
 const current=await repository.generate(form);assert.equal(current.main.summary.annualPoints,205);
 const second=await repository.publish({...form,hasil:'Evaluasi versi kedua'},current);assert.equal(second.version,2);
 assert.equal((await repository.list(form.year)).length,2);
 await assert.rejects(updateDoc(doc(web,'annual_bk_reports',first.id),{version:5}),e=>e.code==='permission-denied');
 await assert.rejects(deleteDoc(doc(web,'annual_bk_reports',first.id)),e=>e.code==='permission-denied');
 await assert.rejects(updateDoc(doc(web,'annual_bk_reports',first.id,'appendix','0000'),{rows:[]}),e=>e.code==='permission-denied');
 await assert.rejects(setDoc(doc(web,'annual_bk_reports',first.id,'appendix','0001'),{index:0,rows:[{name:'Extra'}]}),e=>e.code==='permission-denied');
});
test('wali, inactive BK, and anonymous sessions cannot read drafts, reports, or appendix',async()=>{
 const {form}=reportFixture();await repository.saveDraft(form);const published=await repository.publish(form,await repository.generate(form));
 for(const session of [environment.authenticatedContext('wali'),environment.authenticatedContext('off'),environment.unauthenticatedContext()]){
   const client=session.firestore();
   for(const path of [`annual_report_drafts/2025`,`annual_bk_reports/${published.id}`,`annual_bk_reports/${published.id}/appendix/0000`]) await assert.rejects(getDocFromServer(doc(client,path)),e=>e.code==='permission-denied');
 }
});
test('draft revision prevents another BK from overwriting an outdated evaluation',async()=>{
 const {form}=reportFixture();assert.equal(await repository.saveDraft(form),1);
 const other=annualReportRepository(environment.authenticatedContext('bk2').firestore(),()=> 'bk2');
 await assert.rejects(other.saveDraft({...form,hasil:'Stale change'},0),/diubah pengguna lain/);
 assert.equal((await repository.loadDraft(form.year)).form.hasil,form.hasil);
 assert.equal(await other.saveDraft({...form,hasil:'Reviewed change'},1),2);
});
test('simultaneous publication assigns distinct versions while retaining both reports',async()=>{
 const {form}=reportFixture();const preview=await repository.generate(form);
 const other=annualReportRepository(environment.authenticatedContext('bk2').firestore(),()=> 'bk2');
 const reports=await Promise.all([repository.publish(form,preview),other.publish(form,preview)]);
 assert.deepEqual(reports.map(r=>r.version).sort(),[1,2]);assert.equal((await repository.list(form.year)).length,2);
});
test('appendix chunks are published atomically and a sequence cannot be changed alone',async()=>{
 const {form}=reportFixture();const preview=await repository.generate(form);
 preview.annex=Array.from({length:405},(_,i)=>({kind:'Uji',date:'2025-10-10',studentId:`a${i}`,name:`Siswa ${i}`,kelas:'X-A',category:'Uji',status:'tercatat',points:0}));
 const result=await repository.publish(form,preview);const archive=await repository.loadArchive(result.id,true);
 assert.equal(archive.archive.appendixChunks,3);assert.equal(archive.annex.length,405);
 await assert.rejects(setDoc(doc(web,'annual_report_sequences','2025'),{year:form.year,version:2,lastReportId:'absent'}),e=>e.code==='permission-denied');
 await assert.rejects(setDoc(doc(web,'annual_report_drafts','2025'),{schemaVersion:1,form,revision:1,diperbaruiOleh:'wali',diperbaruiPada:serverTimestamp()}),e=>e.code==='permission-denied');
});
