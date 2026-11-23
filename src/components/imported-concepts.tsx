'use client';

import {ArrowRight,BookOpen,Play} from 'lucide-react';
import type {QuestionSet,StudyState,Subject} from '@/lib/types';
import {Button} from './ui/button';
import {Progress} from './ui/progress';

type ConceptContext={subject:Subject;chapter:string;set:QuestionSet};

export function ImportedConcepts({contexts,study,onStart}:{contexts:ConceptContext[];study:StudyState;onStart:(setId:string)=>void}){
  if(!contexts.length)return null;
  const groups=new Map<string,{subject:Subject;contexts:ConceptContext[]}>();
  for(const context of contexts){
    const group=groups.get(context.subject.id);
    if(group)group.contexts.push(context);
    else groups.set(context.subject.id,{subject:context.subject,contexts:[context]});
  }
  return <section className="mt-8" aria-label="Bài luyện bổ sung">
    <div className="section-heading"><h2>Bài luyện bổ sung</h2></div>
    <p className="small muted mb-5">Các bộ chuyển thể từ tài liệu và câu hỏi bạn nhập thêm, chia theo môn và chương. Câu sai cũng được lưu vào lịch ôn của bạn.</p>
    {[...groups.values()].map(group=><section key={group.subject.id} className="mb-7" aria-label={`Bài luyện ${group.subject.title}`}>
      <div className="chapter-bar"><BookOpen size={17} aria-hidden="true"/><strong>{group.subject.title}</strong><span className="small">{group.contexts.length} bộ luyện</span></div>
      <div className="concept-grid">{group.contexts.map(({chapter,set})=>{
        const eligible=set.questions.filter(question=>question.status!=='ambiguous');
        const mastered=eligible.filter(question=>(study.questionProgress[question.id]?.streak??0)>=2).length;
        const reference=set.questions.length-eligible.length;
        return <article className="concept-card" key={set.id}>
          <div className="eyebrow !mb-2">{chapter}</div>
          <h3 className="text-[1.15rem] font-bold leading-normal mb-2">{set.title}</h3>
          <p>{set.description||'Luyện từng câu, xem giải thích và củng cố những phần còn dễ nhầm.'}</p>
          <div className="concept-progress">
            <span>{set.questions.length} câu · {mastered}/{eligible.length} đã vững{reference>0?` · ${reference} câu tham khảo`:''}</span>
            <Progress value={eligible.length?mastered/eligible.length*100:0} aria-label={`Đã vững ${mastered} trên ${eligible.length} câu có điểm`}/>
          </div>
          {set.sourceUrl&&<a href={set.sourceUrl} target="_blank" rel="noopener noreferrer" className="small underline text-[#315d4c] mb-4">Mở tài liệu của bộ câu hỏi</a>}
          <Button className="w-full" disabled={!set.questions.length} onClick={()=>onStart(set.id)}><Play size={15}/>Bắt đầu luyện tập<ArrowRight size={15}/></Button>
        </article>;
      })}</div>
    </section>)}
  </section>;
}
