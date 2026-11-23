import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseCatalog,flattenCatalog} from '../src/lib/catalog';
import {gradeAnswer,createSession,emptyStudyState,answerSession} from '../src/lib/engine';
import {exportBackup,parseBackup} from '../src/lib/storage';
const catalog=()=>parseCatalog(JSON.parse(readFileSync(new URL('../public/data/catalog.json',import.meta.url),'utf8')));
const questions=()=>flattenCatalog(catalog()).filter(e=>e.set.id.startsWith('nlkt-123-'));
test('123 kết môn preserves 80 questions, two sets, numbering, explanations and review notes',()=>{
  const incoming=parseCatalog(JSON.parse(readFileSync(new URL('../public/data/de-123.json',import.meta.url),'utf8')));
  const entries=questions();assert.equal(entries.length,80);assert.equal(new Set(entries.map(e=>e.set.id)).size,2);
  assert.deepEqual(entries.map(e=>e.question),flattenCatalog(incoming).map(e=>e.question));
  assert.equal(entries.filter(e=>e.question.status==='ambiguous').length,4);
  const exam=createSession({subjectId:'nguyen-ly-ke-toan',setId:'nlkt-123',title:'123',mode:'exam',questions:entries.map(e=>e.question)});assert.equal(exam.questionIds.length,76);
});
test('any accepted single option counts, without requiring all equivalent choices',()=>{
  const question=questions().find(e=>e.question.id==='nlkt-123-1-33')!.question;
  assert.equal(gradeAnswer(question,['A']),true);assert.equal(gradeAnswer(question,['D']),true);assert.equal(gradeAnswer(question,['A','D']),false);assert.equal(gradeAnswer(question,['B']),false);
  const state=emptyStudyState(),session=createSession({subjectId:'nlkt',setId:'123',title:'123',mode:'practice',questions:[question]});
  const answered=answerSession(state,session,question,['D']);assert.equal(answered.state.questionProgress[question.id].correct,1);
  const restored=parseBackup(exportBackup(catalog(),answered.state));const saved=flattenCatalog(restored.catalog).find(e=>e.question.id===question.id)!.question;assert.equal(gradeAnswer(saved,['D']),true);assert.deepEqual(saved.acceptedAnswers,['A','D']);
});
test('alternative answers reject missing primary keys and invalid options',()=>{
  const data=catalog(),question=data.subjects.flatMap(s=>s.chapters).flatMap(c=>c.sets).flatMap(s=>s.questions).find(q=>q.id==='nlkt-123-1-33')!;
  question.acceptedAnswers=['E'];assert.throws(()=>parseCatalog(data),/đáp án E/);
  question.acceptedAnswers=['D'];assert.throws(()=>parseCatalog(data),/đáp án chính/);
});
