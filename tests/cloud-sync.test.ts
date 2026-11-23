import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudSync,type AccountUser,type Snapshot} from '../src/lib/cloud-sync';
import {emptyStudyState} from '../src/lib/engine';
import worker from '../worker/index';
import {localDatabase} from '../scripts/local-d1.mjs';

test('offline queued snapshots survive reload, lost acknowledgements retry once, conflicts preserve local data',async()=>{
  const nativeFetch=globalThis.fetch,previousStorage=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  const map=new Map<string,string>();Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(key:string)=>map.get(key)??null,setItem:(key:string,value:string)=>map.set(key,value),removeItem:(key:string)=>map.delete(key)}});
  const env={DB:localDatabase(),ASSETS:{fetch:async()=>new Response('asset')}} as unknown as Parameters<typeof worker.fetch>[1];
  let cookie='',offline=false,loseAck=false;
  globalThis.fetch=async(input,init)=>{
    if(offline)throw Error('offline');
    const request=new Request('https://loopi.test'+String(input),{...init,headers:{...init?.headers,Origin:'https://loopi.test',Cookie:cookie}});
    const response=await worker.fetch(request,env);const updated=response.headers.get('set-cookie');if(updated)cookie=updated.split(';')[0];
    if(loseAck&&request.method==='PUT'){loseAck=false;throw Error('acknowledgement lost')}
    return response;
  };
  let first:CloudSync|null=null,reloaded:CloudSync|null=null;
  try{
    const registered=await fetch('/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json','X-Loopi-Request':'1'},body:JSON.stringify({username:'sync_learner',password:'local-sync-password-123'})});
    const {user}=await registered.json() as {user:AccountUser};
    first=new CloudSync(()=>{},()=>{});await first.attach(user);
    offline=true;const state={...emptyStudyState(),dailyGoal:30,bookmarks:['nlkt-321-q02']};first.save({state,catalog:null});await assert.rejects(first.flush());assert.ok(['offline','error'].includes(first.status));first.detach();
    offline=false;const loaded:Snapshot[]=[];reloaded=new CloudSync(data=>{loaded.push(data)},()=>{});await reloaded.attach(user);assert.deepEqual(loaded[0].state,state);assert.equal(reloaded.status,'synced');
    loseAck=true;reloaded.save({state:{...state,dailyGoal:20},catalog:null});await assert.rejects(reloaded.flush());await reloaded.flush();assert.equal(reloaded.status,'synced');
    const remote=await (await fetch('/api/progress')).json();assert.equal(remote.revision,2);assert.equal(remote.state.dailyGoal,20);
    await fetch('/api/progress',{method:'PUT',headers:{'Content-Type':'application/json','X-Loopi-Request':'1'},body:JSON.stringify({state:{...state,dailyGoal:15},catalog:null,revision:2,mutationId:crypto.randomUUID()})});
    reloaded.save({state:{...state,dailyGoal:5},catalog:null});await assert.rejects(reloaded.flush());assert.equal(reloaded.status,'conflict');assert.ok(map.has(`loopi:account:${user.id}:v1:before-conflict`));await reloaded.resolveConflict(false);assert.equal(reloaded.snapshot()?.state.dailyGoal,15);assert.equal(reloaded.status,'synced');
  }finally{first?.detach();reloaded?.detach();globalThis.fetch=nativeFetch;if(previousStorage)Object.defineProperty(globalThis,'localStorage',previousStorage);else delete (globalThis as any).localStorage;(env.DB as any).sqlite.close()}
});
