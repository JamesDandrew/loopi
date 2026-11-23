'use client';
import {ExternalLink} from 'lucide-react';
import type {OnlineResource} from '@/lib/knowledge';

export function OnlineResources({resources=[]}:{resources?:OnlineResource[]}){
  if(!resources.length)return null;
  return <section className="external-resources"><div className="section-heading"><h2>Đề khóa trước & nguồn tham khảo</h2></div><p className="small muted mb-4">Mở tài liệu tại nguồn. Thông tin khóa/năm do nơi đăng cung cấp; các bản sưu tầm chưa được UEH xác nhận phát hành.</p><div className="resource-grid">{resources.map(resource=><a key={resource.id} href={resource.url} target="_blank" rel="noopener noreferrer" className="resource-card"><span className="tag">{[resource.cohort,resource.year].filter(Boolean).join(' · ')||'Tham khảo'}</span><h3>{resource.title}<ExternalLink size={16}/></h3><p>{resource.description}</p><span className="resource-provenance">{resource.provenance}</span></a>)}</div></section>
}

export {KnowledgeHub} from './knowledge-reader';
