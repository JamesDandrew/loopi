import { emptyStudyState } from './engine';
import type { AnswerRecord, Catalog, Chapter, Question, QuestionProgress, QuestionSet, QuizMode, QuizSession, StudyState, Subject } from './types';

export const STORAGE_KEYS = {
  studyState: 'nhip-hoc:study:v1',
  customCatalog: 'nhip-hoc:catalog:v1',
} as const;

const MAX_FILE_BYTES = 20 * 1024 * 1024;
const forbidden = new Set(['__proto__', 'prototype', 'constructor']);

function invalid(): never { throw new Error('Dữ liệu không đúng định dạng Loopi. Tệp hiện tại chưa được thay đổi.'); }
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return invalid();
  const record = value as Record<string, unknown>;
  if (Object.keys(record).some(key => forbidden.has(key))) return invalid();
  return record;
}
function text(value: unknown, max = 30_000, empty = false): string {
  if (typeof value !== 'string' || value.length > max || (!empty && !value.trim())) return invalid();
  return value;
}
function id(value: unknown): string {
  const result = text(value, 200);
  if (forbidden.has(result) || /[\u0000-\u001f]/.test(result)) return invalid();
  return result;
}
function number(value: unknown, max = Number.MAX_SAFE_INTEGER): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max) return invalid();
  return value;
}
function count(value: unknown, max = 1_000_000_000): number {
  const result = number(value, max);
  if (!Number.isInteger(result)) return invalid();
  return result;
}
function bool(value: unknown): boolean { if (typeof value !== 'boolean') return invalid(); return value; }
function array(value: unknown, max = 50_000): unknown[] {
  if (!Array.isArray(value) || value.length > max) return invalid();
  return value;
}
function ids(value: unknown, max = 50_000): string[] {
  const result = array(value, max).map(id);
  if (new Set(result).size !== result.length) return invalid();
  return result;
}
function optionalText(value: unknown): string | undefined { return value === undefined ? undefined : text(value, 30_000, true); }
function resource(value:unknown):string {
  const path=text(value,500);
  if(!/^\/resources\/[a-zA-Z0-9_./-]+$/.test(path)||path.includes('..'))return invalid();
  return path;
}

function parseQuestion(value: unknown): Question {
  const source = object(value);
  const status = source.status;
  if (status !== 'verified' && status !== 'corrected' && status !== 'ambiguous') return invalid();
  const options = array(source.options, 26).map(value => {
    const option = object(value);
    return { id: id(option.id), text: text(option.text) };
  });
  if (options.length < 2 || new Set(options.map(option => option.id)).size !== options.length) return invalid();
  const correctAnswers = ids(source.correctAnswers, 26);
  const sourceAnswers = source.sourceAnswers === undefined ? undefined : ids(source.sourceAnswers, 26);
  if ((!correctAnswers.length && status !== 'ambiguous')
    || [...correctAnswers, ...(sourceAnswers ?? [])].some(answer => !options.some(option => option.id === answer))) return invalid();
  const result: Question = {
    id: id(source.id), number: count(source.number, 100_000), prompt: text(source.prompt), options, correctAnswers,
    explanation: text(source.explanation, 50_000, true), tags: array(source.tags, 100).map(value => text(value, 200)), status,
  };
  if (sourceAnswers) result.sourceAnswers = sourceAnswers;
  if(source.acceptedAnswers!==undefined){const accepted=ids(source.acceptedAnswers,26);if(!accepted.length||correctAnswers.length!==1||!accepted.includes(correctAnswers[0])||accepted.some(answer=>!options.some(option=>option.id===answer)))return invalid();result.acceptedAnswers=accepted;}
  if (source.note !== undefined) result.note = optionalText(source.note);
  if (source.sourcePage !== undefined) result.sourcePage = count(source.sourcePage, 100_000);
  if (source.image !== undefined) result.image = resource(source.image);
  return result;
}

function validateCatalog(value: unknown): Catalog {
  const source = object(value);
  if (source.schemaVersion !== 1) return invalid();
  const subjectIds = new Set<string>();
  const setIds = new Set<string>();
  const questionIds = new Set<string>();
  const subjects: Subject[] = array(source.subjects, 100).map(value => {
    const subject = object(value);
    const subjectId = id(subject.id);
    if (subjectIds.has(subjectId)) return invalid();
    subjectIds.add(subjectId);
    const chapterIds = new Set<string>();
    const chapters: Chapter[] = array(subject.chapters, 500).map(value => {
      const chapter = object(value);
      const chapterId = id(chapter.id);
      if (chapterIds.has(chapterId)) return invalid();
      chapterIds.add(chapterId);
      const sets: QuestionSet[] = array(chapter.sets, 500).map(value => {
        const set = object(value);
        const setId = id(set.id);
        if (setIds.has(setId)) return invalid();
        setIds.add(setId);
        const questions = array(set.questions, 10_000).map(parseQuestion);
        for (const question of questions) {
          if (questionIds.has(question.id)) return invalid();
          questionIds.add(question.id);
        }
        if (questionIds.size > 50_000) return invalid();
        const timeLimitMinutes = number(set.timeLimitMinutes, 1440);
        if (timeLimitMinutes < 1) return invalid();
        if(set.kind!==undefined&&set.kind!=='exam'&&set.kind!=='concept')return invalid();
        return { id: setId, title: text(set.title, 500), description: optionalText(set.description), timeLimitMinutes, questions,
          ...(set.kind===undefined?{}:{kind:set.kind as 'exam'|'concept'}),
          ...(set.sourceUrl===undefined?{}:{sourceUrl:resource(set.sourceUrl)}),
        };
      });
      return { id: chapterId, title: text(chapter.title, 500), description: optionalText(chapter.description), sets };
    });
    return {
      id: subjectId, title: text(subject.title, 500), description: optionalText(subject.description),
      color: optionalText(subject.color), icon: optionalText(subject.icon), chapters,
    };
  });
  const updatedAt = text(source.updatedAt, 100);
  if (!Number.isFinite(Date.parse(updatedAt))) return invalid();
  return { schemaVersion: 1, id: id(source.id), title: text(source.title, 500), updatedAt, subjects };
}

function parseSession(value: unknown): QuizSession {
  const source = object(value);
  const modes: QuizMode[] = ['practice', 'exam', 'review', 'daily'];
  if (!modes.includes(source.mode as QuizMode)) return invalid();
  const questionIds = ids(source.questionIds, 10_000);
  const flagged = ids(source.flagged, 10_000);
  const unscoredQuestionIds = source.unscoredQuestionIds === undefined ? [] : ids(source.unscoredQuestionIds, 10_000);
  if ([...flagged, ...unscoredQuestionIds].some(id => !questionIds.includes(id))) return invalid();
  const index = count(source.index, Math.max(0, questionIds.length));
  const answers: Record<string, AnswerRecord> = {};
  for (const [key, value] of Object.entries(object(source.answers))) {
    if (!questionIds.includes(id(key))) return invalid();
    const answer = object(value);
    answers[key] = { selected: ids(answer.selected, 26), correct: bool(answer.correct), at: number(answer.at) };
    if (answer.scored !== undefined) answers[key].scored = bool(answer.scored);
    if (answer.answerKey !== undefined) answers[key].answerKey = ids(answer.answerKey, 26);
    if (answer.questionFingerprint !== undefined) {
      const fingerprint = text(answer.questionFingerprint, 64);
      if (!/^qf1-[0-9a-f]{16}$/.test(fingerprint)) return invalid();
      answers[key].questionFingerprint = fingerprint;
    }
  }
  const session: QuizSession = {
    id: id(source.id), subjectId: id(source.subjectId), setId: id(source.setId), title: text(source.title, 500),
    mode: source.mode as QuizMode, questionIds, index, answers, startedAt: number(source.startedAt),
    flagged, excludedCount: count(source.excludedCount, 50_000), unscoredQuestionIds,
  };
  if (source.deadline !== undefined) session.deadline = number(source.deadline);
  if (source.completedAt !== undefined) session.completedAt = number(source.completedAt);
  if ((session.mode === 'exam' && (session.deadline === undefined || session.deadline < session.startedAt))
    || (session.completedAt !== undefined && session.completedAt < session.startedAt)) return invalid();
  return session;
}

export function parseStudyState(value: unknown): StudyState {
  const source = object(value);
  if (source.version !== 1) return invalid();
  const questionProgress: Record<string, QuestionProgress> = {};
  const progressEntries = Object.entries(object(source.questionProgress));
  if (progressEntries.length > 50_000) return invalid();
  for (const [key, value] of progressEntries) {
    const progress = object(value);
    const parsed: QuestionProgress = {
      attempts: count(progress.attempts), correct: count(progress.correct), wrong: count(progress.wrong),
      streak: count(progress.streak), lastCorrect: bool(progress.lastCorrect),
      lastAt: number(progress.lastAt), nextReviewAt: number(progress.nextReviewAt),
    };
    if (parsed.attempts !== parsed.correct + parsed.wrong || parsed.streak > parsed.correct
      || (parsed.lastCorrect && parsed.streak < 1) || (!parsed.lastCorrect && parsed.streak !== 0)) return invalid();
    questionProgress[id(key)] = parsed;
  }
  const sessions = array(source.sessions, 100).map(parseSession);
  if (new Set(sessions.map(session => session.id)).size !== sessions.length || sessions.some(session => session.completedAt === undefined)) return invalid();
  const activeSession = source.activeSession === null ? null : parseSession(source.activeSession);
  if (activeSession?.completedAt !== undefined || sessions.some(session => session.id === activeSession?.id)) return invalid();
  const activity: Record<string, number> = {};
  const activityEntries = Object.entries(object(source.activity));
  if (activityEntries.length > 36_600) return invalid();
  for (const [date, value] of activityEntries) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(`${date}T00:00:00Z`))
      || new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date) return invalid();
    activity[date] = count(value);
  }
  const dailyGoal = count(source.dailyGoal, 1000);
  if (dailyGoal < 1) return invalid();
  return {
    version: 1, questionProgress, sessions, activeSession, bookmarks: ids(source.bookmarks), activity,
    dailyGoal, updatedAt: number(source.updatedAt),
  };
}

function parseJson(value: string): unknown {
  if (value.length > MAX_FILE_BYTES) throw new Error('Tệp quá lớn. Giới hạn hiện tại là 20 MB.');
  try { return JSON.parse(value) as unknown; } catch { throw new Error('Không đọc được JSON. Hãy chọn tệp sao lưu hợp lệ.'); }
}

export function loadStudyState(): StudyState {
  try {
    const stored = globalThis.localStorage?.getItem(STORAGE_KEYS.studyState);
    return stored ? parseStudyState(parseJson(stored)) : emptyStudyState();
  } catch { return emptyStudyState(); }
}

export function loadCustomCatalog(): Catalog | null {
  try {
    const stored = globalThis.localStorage?.getItem(STORAGE_KEYS.customCatalog);
    return stored ? validateCatalog(parseJson(stored)) : null;
  } catch { return null; }
}

function save(key: string, value: unknown): void {
  try {
    if (!globalThis.localStorage) throw new Error('Storage unavailable');
    // setItem is atomic: a failed quota write leaves the previous value intact.
    globalThis.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    throw new Error('Chưa lưu được trên thiết bị này. Hãy xuất bản sao lưu hoặc kiểm tra dung lượng trình duyệt.');
  }
}

export function saveStudyState(state: StudyState): void { save(STORAGE_KEYS.studyState, parseStudyState(state)); }
export function saveCustomCatalog(catalog: Catalog): void { save(STORAGE_KEYS.customCatalog, validateCatalog(catalog)); }

export function exportBackup(catalog: Catalog, state: StudyState): string {
  return JSON.stringify({
    format: 'nhip-hoc-backup', version: 1, exportedAt: new Date().toISOString(),
    catalog: validateCatalog(catalog), state: parseStudyState(state),
  }, null, 2);
}

/** Validation completes before the UI applies either part of a backup. */
export function parseBackup(value: string): { catalog: Catalog; state: StudyState } {
  const backup = object(parseJson(value));
  if (backup.format !== 'nhip-hoc-backup' || backup.version !== 1) return invalid();
  return { catalog: validateCatalog(backup.catalog), state: parseStudyState(backup.state) };
}

/** Future account sync replaces this adapter without changing study components. */
export interface StudyRepository {
  load(): Promise<StudyState>;
  save(state: StudyState): Promise<void>;
  loadCatalog(): Promise<Catalog | null>;
  saveCatalog(catalog: Catalog): Promise<void>;
}

export const localStudyRepository: StudyRepository = {
  load: async () => loadStudyState(),
  save: async state => saveStudyState(state),
  loadCatalog: async () => loadCustomCatalog(),
  saveCatalog: async catalog => saveCustomCatalog(catalog),
};
