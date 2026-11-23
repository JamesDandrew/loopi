import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import test from 'node:test';
import {flattenCatalog,mergeCatalogs,parseCatalog} from '../src/lib/catalog';
import {knowledgeCatalog,type KnowledgeData} from '../src/lib/knowledge';
import {answerSession,completeSession,createSession,emptyStudyState,sessionStats} from '../src/lib/engine';
import {exportBackup,parseBackup} from '../src/lib/storage';

const seed=()=>parseCatalog(JSON.parse(readFileSync(new URL('../public/data/catalog.json',import.meta.url),'utf8')));
test('all four new attachments are present in full, with stable IDs and source pages',()=>{
  const catalog=seed();const sets=catalog.subjects.flatMap(s=>s.chapters.flatMap(c=>c.sets));
  const expected=[...Array.from({length:16},(_,i)=>[`micro-othk-set${String(i+1).padStart(2,'0')}`,50] as const),['micro-2024',45],['ktvm-k49-00159',40],['nlkt-othk-16',40]];
  for(const [id,count] of expected){
    const set=sets.find(s=>s.id===id);assert.ok(set,`${id} absent`);assert.equal(set.questions.length,count);assert.deepEqual(set.questions.map(q=>q.number),Array.from({length:count as number},(_,i)=>i+1));
    for(const q of set.questions){assert.ok(q.sourcePage);assert.ok(q.explanation.length>25);if(q.status!=='ambiguous')assert.ok(q.correctAnswers.length);}
    if(set.sourceUrl)assert.ok(existsSync(new URL(`../public${set.sourceUrl}`,import.meta.url)),set.sourceUrl);
  }
});
test('unknown source keys stay unscored through session and backup roundtrips',()=>{
  const catalog=seed();const question=structuredClone(flattenCatalog(catalog)[0].question);
  question.status='ambiguous';question.correctAnswers=[];question.image='/resources/test/question.jpg';
  catalog.subjects[0].chapters[0].sets[0].questions=[question];
  const parsed=parseCatalog(catalog);let state=emptyStudyState();
  let session=createSession({subjectId:'test',setId:'test',title:'Test',mode:'practice',questions:[question]});
  ({state,session}=answerSession(state,session,question,[question.options[0].id]));
  ({state,session}=completeSession(state,session));
  assert.equal(sessionStats(session).total,0);assert.equal(Object.keys(state.questionProgress).length,0);
  assert.deepEqual(parseBackup(exportBackup(parsed,state)).state,state);
  assert.deepEqual(parseBackup(exportBackup(parsed,state)).catalog,parsed);
  const exam=createSession({subjectId:'test',setId:'test',title:'Test',mode:'exam',questions:[question]});
  assert.equal(exam.questionIds.length,0);
  question.status='verified';assert.throws(()=>parseCatalog(catalog),/danh sách không được rỗng/);
});
test('question images cannot use remote trackers or escape the public resources folder',()=>{
  for(const image of ['https://tracker.example/q.png','/resources/../secret.png','//example.org/q.png']){
    const catalog=seed();catalog.subjects[0].chapters[0].sets[0].questions[0].image=image;
    assert.throws(()=>parseCatalog(catalog),/resources/);
  }
});
test('published notes and concept practice join the exam bank without losing original IDs',()=>{
  const exams=seed();const data=JSON.parse(readFileSync(new URL('../public/data/knowledge.json',import.meta.url),'utf8')) as KnowledgeData;
  const concepts=knowledgeCatalog(data);const merged=mergeCatalogs(exams,concepts);
  assert.equal(data.subjects.length,2);
  for(const subject of data.subjects){
    assert.ok(subject.chapters.length>=8);assert.ok(subject.sources.some(s=>new URL(s.url).hostname.endsWith('ueh.edu.vn')));
    for(const chapter of subject.chapters){
      assert.ok(chapter.questions.length>=5);assert.ok(chapter.sections.length>0);
      for(const section of chapter.sections)for(const id of section.sourceIds)assert.ok(subject.sources.some(s=>s.id===id),`${section.id}: missing source ${id}`);
      for(const q of chapter.questions)assert.ok(q.explanation.length>30);
    }
  }
  assert.equal(flattenCatalog(merged).length,flattenCatalog(exams).length+flattenCatalog(concepts).length);
  for(const entry of flattenCatalog(exams))assert.ok(flattenCatalog(merged).some(e=>e.question.id===entry.question.id));
  assert.ok(flattenCatalog(concepts).every(e=>e.set.kind==='concept'));
  assert.deepEqual(parseBackup(exportBackup(merged,emptyStudyState())).catalog,merged);
  for(const entry of flattenCatalog(exams))if(entry.question.image)assert.ok(existsSync(new URL(`../public${entry.question.image}`,import.meta.url)),entry.question.image);
});
