import { parseCatalog } from './catalog';
import type { Catalog, Chapter, QuestionSet, Subject } from './types';

export const MAX_IMPORT_BYTES = 8 * 1024 * 1024;

/** RFC 4180 style parser, including quoted commas, escaped quotes and embedded newlines. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let closed = false;
  function pushField() { row.push(field); field = ''; closed = false; }
  function pushRow() {
    pushField();
    if (row.some(value => value.trim() !== '')) rows.push(row);
    row = [];
  }
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (char === '"') { quoted = false; closed = true; }
      else field += char;
      continue;
    }
    if (char === '"') {
      if (field || closed) throw new Error(`CSV: dấu nháy không hợp lệ tại dòng ${rows.length + 1}.`);
      quoted = true;
    } else if (char === ',') pushField();
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      pushRow();
    } else {
      if (closed && char.trim()) throw new Error(`CSV: có ký tự sau dấu nháy đóng tại dòng ${rows.length + 1}.`);
      if (!closed) field += char;
    }
  }
  if (quoted) throw new Error('CSV: thiếu dấu nháy đóng ở cuối file.');
  if (field || row.length || closed) pushRow();
  return rows;
}

function answerList(value: string): string[] {
  return value.split(/[,;|]/).map(value => value.trim()).filter(Boolean);
}

function csvToCatalog(source: string): Catalog {
  const rows = parseCsv(source);
  if (rows.length < 2) throw new Error('CSV cần một dòng tiêu đề và ít nhất một câu hỏi.');
  const headers = rows[0].map(header => header.trim());
  if (new Set(headers).size !== headers.length) throw new Error('CSV: tên cột bị trùng.');
  if (headers.some(header => ['__proto__', 'prototype', 'constructor'].includes(header))) throw new Error('CSV: tên cột không được phép.');
  for (const required of ['prompt', 'A', 'B', 'correctAnswers', 'explanation']) {
    if (!headers.includes(required)) throw new Error(`CSV: thiếu cột bắt buộc ${required}.`);
  }
  const catalog: Catalog = { schemaVersion: 1, id: 'imported-catalog', title: 'Thư viện nhập từ file', updatedAt: new Date().toISOString(), subjects: [] };
  for (let index = 1; index < rows.length; index++) {
    const values = rows[index];
    if (values.length !== headers.length) throw new Error(`CSV dòng ${index + 1}: có ${values.length} ô, cần ${headers.length} ô. Nội dung có dấu phẩy cần đặt trong dấu nháy kép.`);
    const record: Record<string, string> = Object.create(null);
    headers.forEach((header, column) => { record[header] = values[column] ?? ''; });
    const get = (key: string, fallback: string) => record[key]?.trim() || fallback;
    const subjectId = get('subjectId', 'mon-hoc-moi');
    const chapterId = get('chapterId', `${subjectId}-tong-hop`);
    const setId = get('setId', `${chapterId}-bo-de`);
    let subject = catalog.subjects.find(item => item.id === subjectId);
    if (!subject) {
      subject = { id: subjectId, title: get('subject', 'Môn học mới'), chapters: [] } satisfies Subject;
      catalog.subjects.push(subject);
    }
    let chapter = subject.chapters.find(item => item.id === chapterId);
    if (!chapter) {
      chapter = { id: chapterId, title: get('chapter', 'Tổng hợp'), sets: [] } satisfies Chapter;
      subject.chapters.push(chapter);
    }
    let set = chapter.sets.find(item => item.id === setId);
    if (!set) {
      set = { id: setId, title: get('set', 'Bộ đề mới'), timeLimitMinutes: Number(get('timeLimitMinutes', '45')), questions: [] } satisfies QuestionSet;
      if(record.kind?.trim())set.kind=record.kind.trim() as 'exam'|'concept';
      if(record.sourceUrl?.trim())set.sourceUrl=record.sourceUrl.trim();
      chapter.sets.push(set);
    } else if (record.timeLimitMinutes?.trim() && Number(record.timeLimitMinutes) !== set.timeLimitMinutes) {
      throw new Error(`CSV dòng ${index + 1}: thời gian của cùng bộ đề ${setId} phải thống nhất.`);
    }
    const number = Number(get('number', String(set.questions.length + 1)));
    const options = ['A', 'B', 'C', 'D'].filter(option => record[option]?.trim()).map(option => ({ id: option, text: record[option] }));
    set.questions.push({
      id: get('questionId', `${setId}-q${String(number).padStart(2, '0')}`), number,
      prompt: record.prompt, options, correctAnswers: answerList(record.correctAnswers),
      ...(record.sourceAnswers?.trim() ? { sourceAnswers: answerList(record.sourceAnswers) } : {}),
      explanation: record.explanation, ...(record.note ? { note: record.note } : {}),
      ...(record.image?.trim()?{image:record.image.trim()}:{}),
      status: get('status', 'verified') as 'verified', tags: (record.tags || '').split(/[;|]/).map(tag => tag.trim()).filter(Boolean),
    });
  }
  return parseCatalog(catalog);
}

/** File contents remain data; no scripts, formulas or remote URLs are executed. */
export function parseImport(text: string, fileName: string): Catalog {
  if (new TextEncoder().encode(text).byteLength > MAX_IMPORT_BYTES) throw new Error('File quá lớn. Vui lòng chọn file JSON hoặc CSV tối đa 8 MB.');
  const clean = text.replace(/^\uFEFF/, '');
  if (!clean.trim()) throw new Error('File chưa có nội dung.');
  if (/\.csv$/i.test(fileName)) return csvToCatalog(clean);
  if (/\.json$/i.test(fileName)) {
    let value: unknown;
    try { value = JSON.parse(clean); } catch { throw new Error('JSON không hợp lệ. Kiểm tra dấu ngoặc, dấu phẩy và dấu nháy kép.'); }
    return parseCatalog(value);
  }
  throw new Error('Chỉ hỗ trợ file .json hoặc .csv (UTF-8).');
}
