import type {Catalog, Question} from './types';
import {parseCatalog} from './catalog';

export interface KnowledgeSource {id:string;title:string;url:string;note?:string}
export type KnowledgeImportance='core'|'application'|'extension';
export interface KnowledgeSection {
  id:string;title:string;body:string;formula?:string;example?:string;pitfall?:string;sourceIds:string[];
  importance?:KnowledgeImportance;points?:string[];steps?:string[];
  comparison?:{headers:string[];rows:string[][]};exampleSteps?:string[];takeaway?:string;
}
export interface KnowledgeChapter {id:string;title:string;summary:string;learningGoals:string[];sections:KnowledgeSection[];questions:Question[]}
export interface KnowledgeSubject {id:string;title:string;scopeNote:string;sources:KnowledgeSource[];chapters:KnowledgeChapter[]}
export interface OnlineResource {id:string;title:string;subjectId:string;url:string;description:string;provenance:string;year?:string|number;cohort?:string;type:string}
export interface KnowledgeData {version:1;updatedAt?:string;subjects:KnowledgeSubject[];onlineResources?:OnlineResource[]}
export function knowledgeSearchText(value:string){return value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLocaleLowerCase('vi').trim()}
export function sectionSearchText(section:KnowledgeSection){return knowledgeSearchText([section.title,section.body,section.formula,section.example,section.pitfall,section.takeaway,...section.points??[],...section.steps??[],...section.exampleSteps??[],...section.comparison?.headers??[],...section.comparison?.rows.flat()??[]].filter(Boolean).join(' '))}
export function chapterReadingMinutes(chapter:KnowledgeChapter){const text=chapter.sections.map(section=>sectionSearchText(section)).join(' ');return Math.max(1,Math.ceil(text.split(/\s+/).length/220))}
export function knowledgeSetId(chapterId:string){return `concept-${chapterId}`}
export function knowledgeCatalog(data:KnowledgeData):Catalog {
  if(data.version!==1||!Array.isArray(data.subjects)) throw Error('Học liệu chưa đúng định dạng.');
  return parseCatalog({schemaVersion:1,id:'nhip-hoc-knowledge',title:'Luyện theo kiến thức',updatedAt:data.updatedAt??'2026-10-26T00:00:00Z',subjects:data.subjects.map(subject=>({id:subject.id,title:subject.title,chapters:subject.chapters.map(chapter=>({id:`knowledge-${chapter.id}`,title:chapter.title,sets:[{id:knowledgeSetId(chapter.id),title:chapter.title,kind:'concept',description:'Câu hỏi do Loopi biên soạn để củng cố kiến thức; không phải đề thi chính thức.',timeLimitMinutes:15,questions:chapter.questions}]}))}))});
}
