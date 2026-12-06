import test from 'node:test';
import assert from 'node:assert/strict';
import { isValidResponse } from '../src/lib/responseValidation.js';
import { analyzeAssessment } from '../src/lib/assessmentAnalysis.js';
import { encodeAnswers, decodeAnswers, roomValidationMetadata } from '../src/lib/answerCodec.js';

test('format baru dan respons lama dibaca konsisten tanpa kehilangan skor', () => {
  const questions=[{id:'q1'},{id:'q2'}];
  const old=[{questionId:'q1',value:'1'},{questionId:'q2',value:'5'}];
  assert.deepEqual(decodeAnswers(questions,encodeAnswers(old,'scale_5'),'scale_5'),old);
  assert.deepEqual(decodeAnswers(questions,old,'scale_5'),old);
  const peerQ=[{id:'q1',nominationCount:2,requireFirstReason:true}];
  const peer=[{questionId:'q1',values:['a','b'],reason:'Alasan'}];
  assert.deepEqual(decodeAnswers(peerQ,encodeAnswers(peer,'peer_nomination'),'peer_nomination'),peer);
  const meta=roomValidationMetadata(peerQ,[{nisn:'12345',nama:'A',kelas:'X'}],'peer_nomination');
  assert.deepEqual(meta.answerKeys,['q1_0','q1_1']);
  assert.deepEqual(meta.reasonKeys,['q1']);
});

test('respons kosong, butir salah, duplikat dan skala di luar batas tidak diolah', () => {
  const q = [{id:'q1'}, {id:'q2'}];
  assert.equal(isValidResponse(q, []), false);
  assert.equal(isValidResponse(q, [{questionId:'q1', value:'ya'},{questionId:'q1', value:'ya'}]), false);
  for(const value of [0,6,'abc',null,Infinity]) {
    assert.equal(isValidResponse([{id:'q1'}],[{questionId:'q1',value}], 'scale_5'), false);
    const score=analyzeAssessment([{id:'q1',sentiment:'positive'}],[{questionId:'q1',value}], 'scale_5').totalPercent;
    assert.ok(Number.isFinite(score) && score>=0 && score<=100);
  }
  assert.equal(isValidResponse(q, [{questionId:'q1',value:'ya'},{questionId:'q2',value:'tidak'}]), true);
});

test('sosiometri menolak pilihan ganda dan alasan kosong', () => {
  const q=[{id:'q1',nominationCount:2,requireFirstReason:true}];
  assert.equal(isValidResponse(q,[{questionId:'q1',values:['A','a'],reason:'Alasan'}],'peer_nomination'),false);
  assert.equal(isValidResponse(q,[{questionId:'q1',values:['A','B'],reason:''}],'peer_nomination'),false);
  assert.equal(isValidResponse(q,[{questionId:'q1',values:['A','B'],reason:'Alasan'}],'peer_nomination'),true);
});
