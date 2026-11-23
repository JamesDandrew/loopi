'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,BookOpen,CheckCircle2,Clock3,ExternalLink,Lightbulb,ListTree,Play,Search} from 'lucide-react';
import {chapterReadingMinutes,knowledgeSearchText,knowledgeSetId,sectionSearchText,type KnowledgeData,type KnowledgeImportance,type KnowledgeSection} from '@/lib/knowledge';
import type {Catalog,StudyState} from '@/lib/types';
import {Button} from './ui/button';
import {Progress} from './ui/progress';
import {Input} from './ui/input';
import {cn} from '@/lib/utils';

const importanceNames:Record<KnowledgeImportance,string>={core:'Trọng tâm',application:'Vận dụng',extension:'Mở rộng'};
function chapterName(title:string){return title.replace(/^\d+\.\s*/,'')}
function sectionName(title:string){return title.replace(/^\d+(?:\.\d+)*\.\s*/,'')}
function sectionAnchor(chapterId:string,sectionId:string){return `reading-${chapterId}-${sectionId}`}
function jumpTo(id:string){const target=document.getElementById(id);target?.scrollIntoView({behavior:'smooth',block:'start'});target?.focus({preventScroll:true})}
function focusChapter(){const heading=document.querySelector<HTMLElement>('#knowledge-reading article h2');heading?.focus({preventScroll:true});heading?.scrollIntoView({behavior:'smooth',block:'start'})}

function SectionContent({section,index,chapterId,sources}:{section:KnowledgeSection;index:number;chapterId:string;sources:KnowledgeData['subjects'][number]['sources']}){
  const importance=section.importance??'core';
  return <section className="knowledge-section expanded-section">
    <div className="section-kicker"><span className={cn('importance-pill',importance)}>{importanceNames[importance]}</span><span>Đề mục {index+1}</span></div>
    <h3 id={sectionAnchor(chapterId,section.id)} tabIndex={-1}>{sectionName(section.title)}</h3>
    <div className="section-prose">{section.body.split(/\n\s*\n/).map((paragraph,i)=><p key={i}>{paragraph}</p>)}</div>
    {!!section.points?.length&&<ul className="knowledge-points">{section.points.map((point,i)=><li key={i}>{point}</li>)}</ul>}
    {section.formula&&<div className="formula-box"><span>CÔNG THỨC / QUY TẮC</span><p>{section.formula}</p></div>}
    {section.comparison&&<div className="knowledge-table-wrap" role="region" aria-label={`Bảng so sánh: ${section.title}`} tabIndex={0}><span className="table-hint">Vuốt ngang để xem đủ bảng</span><table className="knowledge-table"><caption className="sr-only">{section.title}</caption><thead><tr>{section.comparison.headers.map((header,i)=><th scope="col" key={i}>{header}</th>)}</tr></thead><tbody>{section.comparison.rows.map((row,i)=><tr key={i}>{row.map((cell,j)=>j===0?<th scope="row" key={j}>{cell}</th>:<td key={j}>{cell}</td>)}</tr>)}</tbody></table></div>}
    {!!section.steps?.length&&<div className="solution-method"><h4>Cách làm từng bước</h4><ol>{section.steps.map((step,i)=><li key={i}><span>{i+1}</span><p>{step}</p></li>)}</ol></div>}
    {(section.example||!!section.exampleSteps?.length)&&<div className="worked-example detailed-example"><h4>Ví dụ có lời giải</h4>{section.example&&<p>{section.example}</p>}{!!section.exampleSteps?.length&&<ol>{section.exampleSteps.map((step,i)=><li key={i}>{step}</li>)}</ol>}</div>}
    {section.pitfall&&<div className="pitfall"><Lightbulb size={17}/><p><strong>Dễ nhầm: </strong>{section.pitfall}</p></div>}
    {section.takeaway&&<div className="takeaway-box"><CheckCircle2 size={17}/><p><strong>Chốt lại. </strong>{section.takeaway}</p></div>}
    <div className="section-sources">{sources.filter(source=>section.sourceIds.includes(source.id)).map((source,i)=><a key={source.id} href={source.url} target="_blank" rel="noopener noreferrer" title={source.title}>Đối chiếu {i+1}<ExternalLink size={10}/></a>)}</div>
  </section>;
}

export function KnowledgeHub({data,catalog,mode,study,onPractice,onModeChange}:{data:KnowledgeData;catalog:Catalog;mode:'notes'|'practice';study:StudyState;onPractice:(subjectId:string,chapterId:string)=>void;onModeChange:()=>void}){
  const initialSubject=data.subjects.find(s=>s.id==='kinh-te-vi-mo')??data.subjects[0];
  const [subjectId,setSubjectId]=useState(initialSubject?.id);
  const [chapterId,setChapterId]=useState(initialSubject?.chapters[0]?.id??'all');
  const [query,setQuery]=useState('');
  const [filter,setFilter]=useState<'all'|KnowledgeImportance>('all');
  const pendingChapterFocus=useRef(false);
  useEffect(()=>{if(pendingChapterFocus.current){pendingChapterFocus.current=false;focusChapter()}},[chapterId]);
  const rawSubject=data.subjects.find(s=>s.id===subjectId)??data.subjects[0];
  const subject=useMemo(()=>rawSubject?{...rawSubject,chapters:rawSubject.chapters.map(chapter=>({...chapter,questions:catalog.subjects.find(s=>s.id===rawSubject.id)?.chapters.flatMap(c=>c.sets).find(t=>t.id===knowledgeSetId(chapter.id))?.questions??chapter.questions}))}:undefined,[rawSubject,catalog]);
  const search=knowledgeSearchText(query);
  const chapters=useMemo(()=>subject?.chapters.filter(chapter=>!search||knowledgeSearchText(`${chapter.title} ${chapter.summary}`).includes(search)||chapter.sections.some(section=>sectionSearchText(section).includes(search)))??[],[subject,search]);
  if(!subject)return null;
  const selected=chapterId==='all'?null:subject.chapters.find(chapter=>chapter.id===chapterId)??subject.chapters[0];
  const displayed=search||chapterId==='all'?chapters:selected?[selected]:chapters.slice(0,1);
  const sectionCount=subject.chapters.reduce((total,chapter)=>total+chapter.sections.length,0);
  const importanceCounts={core:0,application:0,extension:0};
  for(const chapter of displayed)for(const section of chapter.sections)if(!search||knowledgeSearchText(`${chapter.title} ${chapter.summary}`).includes(search)||sectionSearchText(section).includes(search))importanceCounts[section.importance??'core']++;
  const updated=data.updatedAt?new Date(data.updatedAt).toLocaleDateString('vi-VN',{timeZone:'Asia/Bangkok'}):'26/10/2026';
  function chooseChapter(id:string){pendingChapterFocus.current=true;setChapterId(id);setQuery('');setFilter('all');if(id===chapterId){pendingChapterFocus.current=false;focusChapter()}}
  function searchChanged(value:string){setQuery(value);setFilter('all');setChapterId(value.trim()?'all':subject!.chapters[0]?.id??'all')}
  return <>
    <div className="page-heading"><div><div className="eyebrow">HỌC HIỂU TRƯỚC, GHI NHỚ SAU</div><h1>{mode==='notes'?'Kiến thức cần nhớ':'Luyện theo kiến thức'}</h1><p className="small muted mt-2">{mode==='notes'?'Học theo đề mục: hiểu bản chất, nắm điều kiện và luyện cách giải.':'Câu hỏi theo chương, có lời giải và tự đưa câu sai vào lịch ôn.'}</p></div><Button variant="outline" size="sm" onClick={onModeChange}>{mode==='notes'?<Play/>:<BookOpen/>}{mode==='notes'?'Sang luyện kiến thức':'Đọc kiến thức'}</Button></div>
    <div className="filter-tabs" role="group" aria-label="Môn học kiến thức">{data.subjects.map(item=><button key={item.id} className={cn('filter-tab',subject.id===item.id&&'active')} aria-pressed={subject.id===item.id} onClick={()=>{setSubjectId(item.id);setChapterId(item.chapters[0]?.id??'all');setQuery('');setFilter('all')}}>{item.title}</button>)}</div>
    <div className="knowledge-intro"><Lightbulb size={23}/><div><strong>Đọc kỹ để hiểu, tra nhanh để nhớ.</strong><p>{subject.chapters.length} chương · {sectionCount} đề mục · {subject.chapters.reduce((total,chapter)=>total+chapter.questions.length,0)} câu tự luyện. Có giải thích chi tiết, công thức, cách làm và ví dụ từng bước.</p><details className="scope-details"><summary>Phạm vi học liệu</summary><p>{subject.scopeNote}</p></details><span>Loopi biên soạn · Cập nhật {updated} · Đối chiếu đề cương lớp của bạn khi ôn thi.</span></div></div>
    <div className="search-field mb-5"><Search/><Input aria-label="Tìm chương hoặc kiến thức" placeholder="Tìm khái niệm, công thức, bút toán hoặc dạng bài…" value={query} onChange={event=>searchChanged(event.target.value)}/></div>
    {!!search&&<div className="knowledge-search-status" role="status"><span>{chapters.length} chương phù hợp với “{query}”</span><button onClick={()=>searchChanged('')}>Xóa tìm kiếm</button></div>}
    {mode==='practice'?<div className="concept-grid">{chapters.map((chapter,i)=>{const eligible=chapter.questions.filter(question=>question.status!=='ambiguous');const learned=eligible.filter(question=>(study.questionProgress[question.id]?.streak??0)>=2).length;return <article className="concept-card" key={chapter.id}><div className="chapter-number">{String(chapter.title.match(/^\d+/)?.[0]??i+1).padStart(2,'0')}</div><h2>{chapterName(chapter.title)}</h2><p>{chapter.summary}</p><div className="concept-progress"><span>{eligible.length} câu · {learned}/{eligible.length} đã vững</span><Progress value={learned/Math.max(1,eligible.length)*100}/></div><Button className="w-full" onClick={()=>onPractice(subject.id,chapter.id)}><Play size={15}/>Luyện chương này<ArrowRight size={15}/></Button></article>})}</div>:<div className="knowledge-layout">
      <label className="knowledge-jump">Chọn chương<select className="select-input" value={chapterId} onChange={event=>chooseChapter(event.target.value)}><option value="all">Tất cả các chương</option>{subject.chapters.map(chapter=><option value={chapter.id} key={chapter.id}>{chapter.title}</option>)}</select></label>
      <nav className="knowledge-index" aria-label="Mục lục kiến thức">{chapters.map((chapter,i)=><button key={chapter.id} onClick={()=>chooseChapter(chapter.id)} aria-current={selected?.id===chapter.id?'true':undefined} className={cn(selected?.id===chapter.id&&'active')}><span>{String(chapter.title.match(/^\d+/)?.[0]??i+1).padStart(2,'0')}</span>{chapterName(chapter.title)}</button>)}</nav>
      <div id="knowledge-reading">
        <div className="reading-filters" role="group" aria-label="Lọc mức độ kiến thức">{(['all','core','application','extension'] as const).filter(value=>value==='all'||importanceCounts[value]>0).map(value=><button key={value} className={cn('filter-tab',filter===value&&'active')} aria-pressed={filter===value} onClick={()=>setFilter(value)}>{value==='all'?'Tất cả đề mục':`${importanceNames[value]} · ${importanceCounts[value]}`}</button>)}</div>
        {displayed.map(chapter=>{
          const titleMatches=knowledgeSearchText(`${chapter.title} ${chapter.summary}`).includes(search);
          const sections=chapter.sections.filter(section=>(filter==='all'||(section.importance??'core')===filter)&&(!search||titleMatches||sectionSearchText(section).includes(search)));
          const chapterIndex=subject.chapters.findIndex(item=>item.id===chapter.id);
          return <article className="knowledge-article expanded-article" key={chapter.id}>
            <div className="eyebrow">{subject.title} · Chương {chapterIndex+1}</div><h2 tabIndex={-1}>{chapterName(chapter.title)}</h2>
            <div className="reading-meta"><span><ListTree size={14}/>{chapter.sections.length} đề mục</span><span><Clock3 size={14}/>Khoảng {chapterReadingMinutes(chapter)} phút đọc</span></div>
            <p className="chapter-summary">{chapter.summary}</p><ul className="learning-goals">{chapter.learningGoals.map(goal=><li key={goal}><CheckCircle2 size={15}/>{goal}</li>)}</ul>
            {!!sections.length&&<nav className="section-toc" aria-label={`Các đề mục trong ${chapter.title}`}><h3>Trong chương này</h3><ol>{sections.map(section=><li key={section.id}><button onClick={()=>jumpTo(sectionAnchor(chapter.id,section.id))}><span>{String(chapter.sections.indexOf(section)+1).padStart(2,'0')}</span>{sectionName(section.title)}<span className={cn('toc-priority',section.importance??'core')}>{importanceNames[section.importance??'core']}</span></button></li>)}</ol></nav>}
            {sections.map(section=><SectionContent key={section.id} chapterId={chapter.id} section={section} index={chapter.sections.indexOf(section)} sources={subject.sources}/>)}
            {!sections.length&&<div className="note-box info">Chương này chưa có đề mục ở mức đã chọn. <button className="underline font-semibold" onClick={()=>setFilter('all')}>Xem tất cả đề mục</button></div>}
            <div className="chapter-practice"><div><strong>Đọc xong, thử tự kiểm tra</strong><p>Giải thích lại bằng lời của bạn trước khi chọn đáp án.</p></div><Button onClick={()=>onPractice(subject.id,chapter.id)}><Play size={15}/>Luyện {chapter.questions.length} câu<ArrowRight size={15}/></Button></div>
            <nav className="chapter-pagination" aria-label="Chuyển chương">{chapterIndex>0?<Button variant="outline" onClick={()=>chooseChapter(subject.chapters[chapterIndex-1].id)}><ArrowLeft size={15}/>Chương trước</Button>:<span/>}{chapterIndex<subject.chapters.length-1&&<Button variant="outline" onClick={()=>chooseChapter(subject.chapters[chapterIndex+1].id)}>Chương tiếp<ArrowRight size={15}/></Button>}</nav>
          </article>;
        })}
        {!chapters.length&&<p className="note-box">Chưa tìm thấy kiến thức phù hợp. Thử từ khóa ngắn hơn hoặc tên khái niệm không dấu.</p>}
      </div>
    </div>}
    <details className="knowledge-sources"><summary>Nguồn đối chiếu của môn học · {subject.sources.length} tài liệu</summary><ul>{subject.sources.map(source=><li key={source.id}><a href={source.url} target="_blank" rel="noopener noreferrer">{source.title}<ExternalLink size={13}/></a>{source.note&&<p>{source.note}</p>}</li>)}</ul></details>
  </>;
}
