import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { flattenCatalog, mergeCatalogs, parseCatalog } from '../src/lib/catalog';
import { parseImport } from '../src/lib/importer';

const fixture = () => {
  const catalog = parseCatalog(JSON.parse(readFileSync(new URL('../public/data/catalog.json', import.meta.url), 'utf8')));
  catalog.subjects=catalog.subjects.filter(s=>s.id==='nguyen-ly-ke-toan').map(s=>({...s,chapters:s.chapters.map(c=>({...c,sets:c.sets.filter(t=>['nlkt-101','nlkt-102','nlkt-103','nlkt-104'].includes(t.id))})).filter(c=>c.sets.length)}));
  return catalog;
};
const firstQuestion = (catalog = fixture()) => catalog.subjects[0].chapters[0].sets[0].questions[0];

test('all four original sets contain 160 questions, explanations and source keys', () => {
  const catalog = fixture();
  const entries = flattenCatalog(catalog);
  assert.equal(entries.length, 160);
  assert.deepEqual(catalog.subjects[0].chapters[0].sets.map(set => [set.id, set.questions.length]), [
    ['nlkt-101', 40], ['nlkt-102', 40], ['nlkt-103', 40], ['nlkt-104', 40],
  ]);
  assert.equal(new Set(entries.map(entry => entry.question.id)).size, 160);
  assert.equal(entries.filter(entry => entry.question.status === 'ambiguous').length, 16);
  for (const { question } of entries) {
    assert.ok(question.explanation.length > 20);
    assert.ok(question.sourceAnswers?.length);
    assert.ok(question.sourcePage && question.sourcePage >= 2 && question.sourcePage <= 40);
  }
  assert.equal(entries.find(entry => entry.question.id === 'nlkt-101-q35')?.question.status, 'corrected');
});

test('validation rejects globally duplicated question IDs and invalid answers', () => {
  const duplicate = fixture();
  duplicate.subjects[0].chapters[0].sets[1].questions[0].id = firstQuestion(duplicate).id;
  assert.throws(() => parseCatalog(duplicate), /ID câu hỏi bị trùng/);
  const invalid = fixture();
  firstQuestion(invalid).correctAnswers = ['E'];
  assert.throws(() => parseCatalog(invalid), /đáp án E không có/);
  firstQuestion(invalid).correctAnswers = ['D', 'D'];
  assert.throws(() => parseCatalog(invalid), /đáp án không được lặp/);
});

test('validation rejects duplicate set IDs across different subjects before import is applied', () => {
  const catalog = fixture();
  const anotherSubject = structuredClone(catalog.subjects[0]);
  anotherSubject.id = 'ke-toan-nang-cao';
  anotherSubject.title = 'Kế toán nâng cao';
  anotherSubject.chapters = anotherSubject.chapters.slice(0, 1);
  anotherSubject.chapters[0].sets = anotherSubject.chapters[0].sets.slice(0, 1);
  for (const question of anotherSubject.chapters[0].sets[0].questions) question.id = `advanced-${question.id}`;
  catalog.subjects.push(anotherSubject);
  assert.throws(() => parseCatalog(catalog), /ID bộ đề bị trùng.*nlkt-101/);
  anotherSubject.chapters[0].sets[0].id = 'advanced-nlkt-101';
  assert.equal(parseCatalog(catalog).subjects.length, 2);
});

test('explanation is required and unsafe object keys are rejected', () => {
  const invalid = fixture();
  firstQuestion(invalid).explanation = '  ';
  assert.throws(() => parseCatalog(invalid), /explanation/);
  assert.throws(() => parseImport('{"__proto__":{"polluted":true}}', 'unsafe.json'), /tên trường không được phép/);
  assert.equal(({} as Record<string, unknown>).polluted, undefined);
});

test('CSV import preserves quoted commas, escaped quotation marks and multiline explanation', () => {
  const csv = 'subjectId,subject,chapterId,chapter,setId,set,questionId,number,prompt,A,B,C,D,correctAnswers,explanation\r\n' +
    'toan,Toán,c1,Chương 1,s1,Bộ 1,math-q1,1,"Chọn kết quả 1,5 + 1,5",3,4,5,6,A,"Tính tổng: 1,5 + 1,5 = 3.\nĐáp án ""A"" đúng."';
  const parsed = parseImport(csv, 'questions.csv');
  assert.equal(flattenCatalog(parsed)[0].question.prompt, 'Chọn kết quả 1,5 + 1,5');
  assert.equal(flattenCatalog(parsed)[0].question.explanation, 'Tính tổng: 1,5 + 1,5 = 3.\nĐáp án "A" đúng.');
  assert.throws(() => parseImport(csv.replace('"Chọn kết quả 1,5 + 1,5"', 'Chọn kết quả 1,5 + 1,5'), 'broken.csv'), /có \d+ ô/);
});

test('JSON roundtrip and both example files import successfully', () => {
  const catalog = fixture();
  assert.deepEqual(parseImport(JSON.stringify(catalog), 'backup.json'), catalog);
  for (const file of ['example-import.json', 'example-import.csv']) {
    const example = parseImport(readFileSync(new URL(`../public/data/${file}`, import.meta.url), 'utf8'), file);
    assert.ok(flattenCatalog(example).length > 0);
    const merged = mergeCatalogs(catalog, example);
    assert.equal(flattenCatalog(merged).length, 161);
    assert.equal(merged.subjects[0].description, catalog.subjects[0].description);
    assert.equal(merged.subjects[0].color, catalog.subjects[0].color);
  }
});

test('upsert updates an existing ID, preserves other questions, and does not mutate input', () => {
  const base = fixture();
  const extra = structuredClone(base);
  extra.subjects[0].chapters[0].sets = extra.subjects[0].chapters[0].sets.slice(0, 1);
  extra.subjects[0].chapters[0].sets[0].questions = [structuredClone(firstQuestion(extra))];
  firstQuestion(extra).explanation = 'Giải thích đã được cập nhật bằng cùng ID câu hỏi.';
  const merged = mergeCatalogs(base, extra);
  assert.equal(flattenCatalog(merged).length, 160);
  assert.equal(firstQuestion(merged).explanation, firstQuestion(extra).explanation);
  assert.notEqual(firstQuestion(base).explanation, firstQuestion(extra).explanation);
  firstQuestion(merged).options[0].text = 'Thay đổi bản sao';
  assert.notEqual(firstQuestion(base).options[0].text, 'Thay đổi bản sao');
});

test('CSV supports multiple answers, rejects duplicates, and supplies optional grouping defaults', () => {
  const csv = 'prompt,A,B,C,correctAnswers,explanation\nChọn hai số chẵn,2,4,5,"A,B",2 và 4 chia hết cho 2.';
  const parsed = parseImport(csv, 'minimal.csv');
  assert.deepEqual(flattenCatalog(parsed)[0].question.correctAnswers, ['A', 'B']);
  assert.throws(() => parseImport(csv.replace('"A,B"', '"A,A"'), 'duplicate.csv'), /đáp án không được lặp/);
  assert.throws(() => parseImport(csv.replace('"A,B"', '"A,E"'), 'invalid.csv'), /đáp án E không có/);
});
