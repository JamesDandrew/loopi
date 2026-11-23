import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {chapterReadingMinutes,knowledgeSearchText,sectionSearchText,type KnowledgeData,type KnowledgeSection} from '../src/lib/knowledge';
const data=()=>JSON.parse(readFileSync(new URL('../public/data/knowledge.json',import.meta.url),'utf8')) as KnowledgeData;

test('expanded notes cover all twenty chapters with detailed, sourced and consistently grouped sections',()=>{
  let words=0;let sectionCount=0;
  for(const subject of data().subjects){
    assert.equal(subject.chapters.length,10);
    for(const chapter of subject.chapters){
      assert.ok(chapter.sections.length>=6,chapter.id);
      assert.equal(new Set(chapter.sections.map(section=>section.id)).size,chapter.sections.length);
      assert.ok(chapter.sections.some(section=>section.importance==='application'),chapter.id);
      assert.ok(chapter.sections.some(section=>section.steps?.length),chapter.id);
      assert.ok(chapter.sections.some(section=>section.exampleSteps?.length),chapter.id);
      assert.ok(chapterReadingMinutes(chapter)>=5,chapter.id);
      for(const section of chapter.sections){
        sectionCount++;words+=sectionSearchText(section).split(/\s+/).length;
        assert.ok(section.body.length>=120,`${chapter.id}/${section.id}`);
        assert.ok(['core','application','extension'].includes(section.importance??'core'));
        for(const sourceId of section.sourceIds)assert.ok(subject.sources.some(source=>source.id===sourceId),sourceId);
        if(section.comparison){assert.ok(section.comparison.headers.length>=2);for(const row of section.comparison.rows)assert.equal(row.length,section.comparison.headers.length)}
      }
    }
  }
  assert.ok(sectionCount>=120);assert.ok(words>=18000);
});

test('knowledge search supports Vietnamese without accents and includes worked steps and table content',()=>{
  assert.equal(knowledgeSearchText('ĐỘ CO GIÃN'),'do co gian');
  const section:KnowledgeSection={id:'test',title:'Ví dụ',body:'Kiến thức',sourceIds:[],steps:['Định khoản Nợ Có'],exampleSteps:['Tính giá trị FIFO'],comparison:{headers:['Chỉ tiêu','Cách tính'],rows:[['Phải thu','Giá trị thuần có thể thực hiện']]},takeaway:'Đối chiếu cân bằng'};
  const indexed=sectionSearchText(section);
  for(const term of ['dinh khoan no co','fifo','gia tri thuan','doi chieu can bang'])assert.ok(indexed.includes(term),term);
});
