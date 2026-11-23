import type { Catalog, Chapter, Question, QuestionSet, QuestionStatus, Subject } from './types';

export type CatalogEntry = { subject: Subject; chapter: Chapter; set: QuestionSet; question: Question };

export function flattenCatalog(catalog: Catalog): CatalogEntry[] {
  return catalog.subjects.flatMap(subject => subject.chapters.flatMap(chapter =>
    chapter.sets.flatMap(set => set.questions.map(question => ({ subject, chapter, set, question })))));
}

const STATUS = new Set<QuestionStatus>(['verified', 'corrected', 'ambiguous']);
const UNSAFE_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

function fail(path: string, message: string): never {
  throw new Error(`${path}: ${message}`);
}

function checkSafe(value: unknown, depth = 0): void {
  if (depth > 14) fail('Dữ liệu', 'lồng nhau quá nhiều cấp.');
  if (value === null || typeof value !== 'object') return;
  if (!Array.isArray(value)) {
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== null && prototype !== Object.prototype) fail('Dữ liệu', 'chỉ chấp nhận đối tượng JSON thông thường.');
  }
  for (const [key, child] of Object.entries(value)) {
    if (UNSAFE_KEYS.has(key)) fail('Dữ liệu', `tên trường không được phép: ${key}.`);
    checkSafe(child, depth + 1);
  }
}

function object(value: unknown, path: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(path, 'cần là một đối tượng.');
  return value as Record<string, unknown>;
}

function array(value: unknown, path: string, max: number, allowEmpty = false): unknown[] {
  if (!Array.isArray(value)) fail(path, 'cần là một danh sách.');
  if (!allowEmpty && !value.length) fail(path, 'danh sách không được rỗng.');
  if (value.length > max) fail(path, `vượt giới hạn ${max} mục.`);
  return value;
}

function text(value: unknown, path: string, max = 16000): string {
  if (typeof value !== 'string' || !value.trim()) fail(path, 'cần có nội dung văn bản.');
  if (value.length > max) fail(path, `nội dung dài quá ${max} ký tự.`);
  return value;
}

function optionalText(value: unknown, path: string, max = 16000): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  return text(value, path, max);
}

function positiveInteger(value: unknown, path: string, max = 100000): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > max) fail(path, `cần là số nguyên từ 1 đến ${max}.`);
  return value;
}

function id(value: unknown, path: string): string {
  const result = text(value, path, 120);
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_.:-]*$/.test(result)) fail(path, 'ID chỉ dùng chữ không dấu, số và các dấu - _ . :');
  return result;
}

function localResource(value:unknown,path:string):string {
  const result=text(value,path,500);
  if(!/^\/resources\/[a-zA-Z0-9_./-]+$/.test(result)||result.includes('..')) fail(path,'chỉ nhận tệp trong /resources/.');
  return result;
}

function uniqueIds<T extends { id: string }>(items: T[], path: string): T[] {
  const ids = new Set<string>();
  for (const item of items) {
    if (ids.has(item.id)) fail(path, `ID bị trùng: ${item.id}.`);
    ids.add(item.id);
  }
  return items;
}

/** Validate and copy untrusted catalog data; never retains the input object. */
export function parseCatalog(value: unknown): Catalog {
  checkSafe(value);
  const root = object(value, 'Dữ liệu');
  if (root.schemaVersion !== 1) fail('schemaVersion', 'chỉ hỗ trợ phiên bản 1.');
  const questionIds = new Set<string>();
  const setIds = new Set<string>();
  let totalQuestions = 0;
  function parseQuestion(value: unknown, path: string): Question {
    const q = object(value, path);
    const questionId = id(q.id, `${path}.id`);
    if (questionIds.has(questionId)) fail(path, `ID câu hỏi bị trùng trong dữ liệu: ${questionId}.`);
    questionIds.add(questionId);
    if (++totalQuestions > 50000) fail('Dữ liệu', 'tối đa 50.000 câu hỏi mỗi lần nhập.');
    const options = uniqueIds(array(q.options, `${path}.options`, 12).map((value, i) => {
      const option = object(value, `${path}.options[${i + 1}]`);
      return { id: id(option.id, `${path}.options[${i + 1}].id`), text: text(option.text, `${path}.options[${i + 1}].text`) };
    }), `${path}.options`);
    if (options.length < 2) fail(`${path}.options`, 'mỗi câu cần ít nhất 2 phương án.');
    const optionIds = new Set(options.map(option => option.id));
    function answers(value: unknown, field: string): string[] {
      const result = array(value, `${path}.${field}`, options.length, q.status === 'ambiguous').map((answer, i) => id(answer, `${path}.${field}[${i + 1}]`));
      if (new Set(result).size !== result.length) fail(`${path}.${field}`, 'đáp án không được lặp.');
      for (const answer of result) if (!optionIds.has(answer)) fail(`${path}.${field}`, `đáp án ${answer} không có trong phương án của câu hỏi.`);
      return result;
    }
    const status = q.status ?? 'verified';
    if (typeof status !== 'string' || !STATUS.has(status as QuestionStatus)) fail(`${path}.status`, 'chỉ nhận verified, corrected hoặc ambiguous.');
    const acceptedAnswers=q.acceptedAnswers===undefined?undefined:answers(q.acceptedAnswers,'acceptedAnswers');
    if(acceptedAnswers&&(!Array.isArray(q.correctAnswers)||q.correctAnswers.length!==1||!acceptedAnswers.includes(q.correctAnswers[0] as string)))fail(path,'acceptedAnswers chỉ dành cho câu chọn một đáp án và phải chứa đáp án chính.');
    return {
      id: questionId,
      number: positiveInteger(q.number, `${path}.number`),
      prompt: text(q.prompt, `${path}.prompt`), options,
      correctAnswers: answers(q.correctAnswers, 'correctAnswers'),
      ...(acceptedAnswers?{acceptedAnswers}:{}),
      ...(q.sourceAnswers === undefined ? {} : { sourceAnswers: answers(q.sourceAnswers, 'sourceAnswers') }),
      explanation: text(q.explanation, `${path}.explanation`),
      ...(q.note === undefined ? {} : { note: typeof q.note === 'string' && q.note === '' ? '' : text(q.note, `${path}.note`) }),
      tags: array(q.tags ?? [], `${path}.tags`, 30, true).map((tag, i) => text(tag, `${path}.tags[${i + 1}]`, 100)),
      status: status as QuestionStatus,
      ...(q.image === undefined ? {} : {image: localResource(q.image, `${path}.image`)}),
      ...(q.sourcePage === undefined ? {} : { sourcePage: positiveInteger(q.sourcePage, `${path}.sourcePage`) }),
    };
  }
  function parseSet(value: unknown, path: string): QuestionSet {
    const set = object(value, path);
    const setId = id(set.id, `${path}.id`);
    if (setIds.has(setId)) fail(path, `ID bộ đề bị trùng trong dữ liệu: ${setId}. Mỗi bộ đề cần ID riêng, kể cả khác môn hoặc chương.`);
    setIds.add(setId);
    const questions = uniqueIds(array(set.questions, `${path}.questions`, 50000).map((q, i) => parseQuestion(q, `${path}.câu[${i + 1}]`)), `${path}.questions`);
    const numbers = questions.map(q => q.number);
    if (new Set(numbers).size !== numbers.length) fail(path, 'số thứ tự câu bị trùng trong cùng bộ đề.');
    if (set.kind !== undefined && set.kind !== 'exam' && set.kind !== 'concept') fail(path, 'kind chỉ nhận exam hoặc concept.');
    return { id: setId, title: text(set.title, `${path}.title`, 300),
      ...(set.kind === undefined ? {} : {kind:set.kind as 'exam'|'concept'}),
      ...(set.sourceUrl === undefined ? {} : {sourceUrl:localResource(set.sourceUrl, `${path}.sourceUrl`)}),
      description: optionalText(set.description, `${path}.description`),
      timeLimitMinutes: positiveInteger(set.timeLimitMinutes ?? 45, `${path}.timeLimitMinutes`, 600), questions };
  }
  function parseChapter(value: unknown, path: string): Chapter {
    const chapter = object(value, path);
    return { id: id(chapter.id, `${path}.id`), title: text(chapter.title, `${path}.title`, 300),
      description: optionalText(chapter.description, `${path}.description`),
      sets: uniqueIds(array(chapter.sets, `${path}.sets`, 10000).map((set, i) => parseSet(set, `${path}.bộ đề[${i + 1}]`)), `${path}.sets`) };
  }
  const subjects = uniqueIds(array(root.subjects, 'subjects', 250).map((value, i): Subject => {
    const path = `Môn[${i + 1}]`;
    const subject = object(value, path);
    return { id: id(subject.id, `${path}.id`), title: text(subject.title, `${path}.title`, 300),
      description: optionalText(subject.description, `${path}.description`), color: optionalText(subject.color, `${path}.color`, 80),
      icon: optionalText(subject.icon, `${path}.icon`, 100),
      chapters: uniqueIds(array(subject.chapters, `${path}.chapters`, 1000).map((chapter, j) => parseChapter(chapter, `${path}.chương[${j + 1}]`)), `${path}.chapters`) };
  }), 'subjects');
  const updatedAt = text(root.updatedAt, 'updatedAt', 80);
  if (!Number.isFinite(Date.parse(updatedAt))) fail('updatedAt', 'ngày cập nhật không hợp lệ; dùng định dạng ISO 8601.');
  return { schemaVersion: 1, id: id(root.id, 'id'), title: text(root.title, 'title', 300), updatedAt, subjects };
}

function upsert<T extends { id: string }>(base: T[], extra: T[], combine: (a: T, b: T) => T): T[] {
  const result = base.map(item => structuredClone(item));
  for (const item of extra) {
    const index = result.findIndex(current => current.id === item.id);
    if (index === -1) result.push(structuredClone(item));
    else result[index] = combine(result[index], structuredClone(item));
  }
  return result;
}

function defined<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, field]) => field !== undefined)) as Partial<T>;
}

/** Same IDs update in place; new subjects/chapters/sets/questions append without deleting old items. */
export function mergeCatalogs(base: Catalog, extra: Catalog): Catalog {
  const current = parseCatalog(base);
  const incoming = parseCatalog(extra);
  const subjects = upsert(current.subjects, incoming.subjects, (a, b) => ({ ...a, ...defined(b),
    chapters: upsert(a.chapters, b.chapters, (c, d) => ({ ...c, ...defined(d),
      sets: upsert(c.sets, d.sets, (e, f) => ({ ...e, ...defined(f),
        questions: upsert(e.questions, f.questions, (_previous, next) => next),
      })),
    })),
  }));
  return parseCatalog({ ...current, updatedAt: new Date().toISOString(), subjects });
}
