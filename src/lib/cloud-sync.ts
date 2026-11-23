import type {Catalog,StudyState} from './types';
import {emptyStudyState} from './engine';
import {parseCatalog} from './catalog';
import {parseStudyState} from './storage';

export type AccountUser={id:string;username:string;role:'learner'|'admin'};
export type Snapshot={state:StudyState;catalog:Catalog|null};
export type CloudStatus='guest'|'loading'|'synced'|'pending'|'offline'|'conflict'|'expired'|'error';
type Saved=Snapshot&{revision:number;dirty:boolean;mutationId:string};
export class RequestError extends Error {constructor(message:string,public status:number,public data:Record<string,unknown>){super(message)}}
export async function request<T=Record<string,unknown>>(path:string,method='GET',body?:unknown):Promise<T>{
  const response=await fetch(path,{method,credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-Loopi-Request':'1'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(20000)});
  let value;try{value=await response.json()}catch{throw new Error('Dịch vụ tài khoản chưa phản hồi. Hãy thử lại khi có mạng.')}
  if(!response.ok)throw new RequestError(value.error??'Chưa gửi được dữ liệu.',response.status,value);return value as T;
}
function normalize(value:unknown):Snapshot&{revision:number}{const row=value as {state:unknown;catalog:unknown;revision:unknown};if(!Number.isInteger(row.revision)||Number(row.revision)<0)throw Error('Phiên bản dữ liệu không hợp lệ.');return {state:row.state===null?emptyStudyState():parseStudyState(row.state),catalog:row.catalog===null?null:parseCatalog(row.catalog),revision:Number(row.revision)}}
export class CloudSync {
  user:AccountUser|null=null;status:CloudStatus='guest';message='';remote:(Snapshot&{revision:number})|null=null;
  private saved:Saved|null=null;private timer:ReturnType<typeof setTimeout>|undefined;private flight:Promise<void>|null=null;private generation=0;
  constructor(private onSnapshot:(data:Snapshot)=>void,private onStatus:()=>void){}
  private key(){return `loopi:account:${this.user!.id}:v1`}
  private persist(){if(this.saved)localStorage.setItem(this.key(),JSON.stringify(this.saved))}
  private statusTo(status:CloudStatus,message=''){this.status=status;this.message=message;this.onStatus()}
  private backup(){if(this.saved)localStorage.setItem(this.key()+':before-conflict',JSON.stringify(this.saved))}
  async attach(user:AccountUser){
    this.generation++;this.user=user;this.saved=null;this.remote=null;this.statusTo('loading');
    let cached:Saved|null=null;
    const raw=localStorage.getItem(this.key());if(raw){const value=JSON.parse(raw);cached={...normalize(value),dirty:value.dirty===true,mutationId:typeof value.mutationId==='string'?value.mutationId:crypto.randomUUID()}}
    const generation=this.generation;
    try{
      const remote=normalize(await request('/api/progress'));if(generation!==this.generation)return;
      if(cached?.dirty){this.saved=cached;this.onSnapshot(cached);if(cached.revision!==remote.revision){this.remote=remote;this.backup();this.statusTo('conflict','Có tiến độ mới trên thiết bị khác. Chọn bản để tiếp tục.')}else{this.statusTo('pending');await this.flush()}}
      else{this.saved={...remote,dirty:false,mutationId:crypto.randomUUID()};this.persist();this.onSnapshot(remote);this.statusTo('synced')}
    }catch(error){if(generation!==this.generation)return;if(!this.saved&&cached){this.saved=cached;this.onSnapshot(cached)}this.fail(error);throw error;}
  }
  save(data:Snapshot){
    if(!this.user||!this.saved)throw Error('Tài khoản chưa tải xong. Hãy đợi hoặc thử kết nối lại.');
    this.saved={...data,revision:this.saved.revision,dirty:true,mutationId:crypto.randomUUID()};this.persist();
    if(this.status!=='conflict'&&this.status!=='expired'){this.statusTo('pending');clearTimeout(this.timer);this.timer=setTimeout(()=>{void this.flush().catch(()=>{})},700)}
  }
  private fail(error:unknown){
    if(error instanceof RequestError&&error.status===409&&error.data.conflict){this.remote=normalize(error.data.conflict);this.backup();this.statusTo('conflict',error.message)}
    else if(error instanceof RequestError&&error.status===401)this.statusTo('expired',error.message);
    else this.statusTo(typeof navigator!=='undefined'&&!navigator.onLine?'offline':'error',(error as Error).message??'Chưa kết nối được máy chủ.');
  }
  private canFlush(){return this.status!=='conflict'&&this.status!=='expired'}
  async flush():Promise<void>{
    clearTimeout(this.timer);if(this.flight){await this.flight;if(this.saved?.dirty&&this.status!=='conflict'&&this.status!=='expired')return this.flush();return;}
    if(!this.user||!this.saved?.dirty)return;
    if(this.status==='conflict'||this.status==='expired')throw Error(this.message);
    const sent=structuredClone(this.saved),generation=this.generation;
    this.flight=(async()=>{try{
      const result=await request<{revision:number}>('/api/progress','PUT',sent);if(generation!==this.generation)return;
      if(!this.saved)return;this.saved.revision=result.revision;
      if(this.saved.mutationId===sent.mutationId)this.saved.dirty=false;
      this.persist();this.statusTo(this.saved.dirty?'pending':'synced');
    }catch(error){if(generation===this.generation)this.fail(error);throw error;}finally{this.flight=null}})();
    await this.flight;if(this.saved?.dirty&&this.canFlush())await this.flush();
  }
  async refresh(){
    if(!this.user||!this.saved||this.flight||this.status==='conflict'||this.status==='expired')return;
    if(this.saved.dirty){await this.flush();return;}
    const generation=this.generation;try{const remote=normalize(await request('/api/progress'));if(generation!==this.generation||this.saved.dirty)return;if(remote.revision!==this.saved.revision){this.saved={...remote,dirty:false,mutationId:crypto.randomUUID()};this.persist();this.onSnapshot(remote)}this.statusTo('synced')}catch(error){this.fail(error)}
  }
  async resolveConflict(keepLocal:boolean){
    if(!this.remote||!this.saved)return;
    this.backup();if(keepLocal){this.saved.revision=this.remote.revision;this.saved.dirty=true;this.saved.mutationId=crypto.randomUUID();this.remote=null;this.persist();this.statusTo('pending');await this.flush()}
    else{this.saved={...this.remote,dirty:false,mutationId:crypto.randomUUID()};this.remote=null;this.persist();this.onSnapshot(this.saved);this.statusTo('synced')}
  }
  snapshot(){return this.saved?{state:this.saved.state,catalog:this.saved.catalog}:null}
  detach(){this.generation++;clearTimeout(this.timer);this.user=null;this.saved=null;this.remote=null;this.statusTo('guest')}
}
