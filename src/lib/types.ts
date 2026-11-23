export type QuestionStatus = 'verified' | 'corrected' | 'ambiguous';
export interface Question {
  id: string; number: number; prompt: string;
  options: {id:string; text:string}[];
  correctAnswers: string[]; sourceAnswers?: string[]; acceptedAnswers?:string[];
  explanation: string; note?: string; tags: string[];
  status: QuestionStatus; sourcePage?: number; image?:string;
}
export interface QuestionSet {id:string; title:string; description?:string; kind?:'exam'|'concept'; sourceUrl?:string; timeLimitMinutes:number; questions:Question[];}
export interface Chapter {id:string; title:string; description?:string; sets:QuestionSet[];}
export interface Subject {id:string; title:string; description?:string; color?:string; icon?:string; chapters:Chapter[];}
export interface Catalog {schemaVersion:1; id:string; title:string; updatedAt:string; subjects:Subject[];}
export type QuizMode = 'practice'|'exam'|'review'|'daily';
export interface AnswerRecord {selected:string[]; correct:boolean; at:number; scored?:boolean; answerKey?:string[]; questionFingerprint?:string;}
export interface QuizSession {
  id:string; subjectId:string; setId:string; title:string; mode:QuizMode;
  questionIds:string[]; index:number; answers:Record<string,AnswerRecord>;
  startedAt:number; deadline?:number; completedAt?:number;
  flagged:string[]; excludedCount:number; unscoredQuestionIds?:string[];
}
export interface QuestionProgress {attempts:number; correct:number; wrong:number; streak:number; lastCorrect:boolean; lastAt:number; nextReviewAt:number;}
export interface StudyState {
  version:1; questionProgress:Record<string,QuestionProgress>;
  sessions:QuizSession[]; activeSession:QuizSession|null;
  bookmarks:string[]; activity:Record<string,number>;
  dailyGoal:number; updatedAt:number;
}
