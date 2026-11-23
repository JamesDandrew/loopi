import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker from '../worker/index';
import {emptyStudyState} from '../src/lib/engine';
import {parseCatalog,flattenCatalog} from '../src/lib/catalog';
// The SQLite adapter executes the same prepared statements and schema used with D1.
import {localDatabase} from '../scripts/local-d1.mjs';

const origin='https://loopi.test';
function environment(){return {DB:localDatabase(),ASSETS:{fetch:async()=>new Response('asset')},ADMIN_SETUP_TOKEN:'local-test-setup-token-only'}}
async function call(env:ReturnType<typeof environment>,path:string,method='GET',body?:unknown,cookie='',external=false){
  const response=await worker.fetch(new Request(origin+path,{method,headers:{'Content-Type':'application/json','X-Loopi-Request':'1',...(method==='GET'?{}:{Origin:external?'https://other.test':origin}),...(cookie?{Cookie:cookie}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})}),env as unknown as Parameters<typeof worker.fetch>[1]);
  const data=await response.json() as any;return {response,data,cookie:response.headers.get('set-cookie')?.split(';')[0]??cookie};
}
const password='local-test-password-123';
test('321 is valid, public, contains 50 preserved questions in accounting',()=>{
  const data=parseCatalog(JSON.parse(readFileSync('public/data/catalog.json','utf8')));
  const accounting=data.subjects.find(s=>s.id==='nguyen-ly-ke-toan')!;
  const set=accounting.chapters.flatMap(c=>c.sets).find(s=>s.id==='nlkt-321')!;
  assert.equal(set.questions.length,50);assert.equal(set.timeLimitMinutes,75);
  const original=parseCatalog(JSON.parse(readFileSync('public/data/de-321.json','utf8')));
  assert.deepEqual(set.questions,flattenCatalog(original).map(e=>e.question));
});
test('accounts use hashed passwords, secure cookies, session identity, and reject CSRF',async()=>{
  const env=environment();
  const blocked=await call(env,'/api/auth/register','POST',{username:'learner',password},'',true);assert.equal(blocked.response.status,403);
  const result=await call(env,'/api/auth/register','POST',{username:'Learner',password});assert.equal(result.response.status,200);assert.equal(result.data.user.role,'learner');
  const cookie=result.response.headers.get('set-cookie')!;for(const field of ['HttpOnly','Secure','SameSite=Strict','__Host-'])assert.ok(cookie.includes(field));
  const stored=env.DB.sqlite.prepare('SELECT password_hash,salt FROM users').get()!;assert.notEqual(stored.password_hash,password);assert.equal(String(stored.password_hash).length,128);
  assert.equal((await call(env,'/api/auth/me','GET',undefined,result.cookie)).data.user.username,'Learner');
  assert.equal((await call(env,'/api/auth/login','POST',{username:'learner',password:'incorrect-password-123'})).response.status,401);
  assert.equal((await call(env,'/api/auth/login','POST',{username:'LEARNER',password})).response.status,200);
  await call(env,'/api/auth/logout','POST',{},result.cookie);assert.equal((await call(env,'/api/auth/me','GET',undefined,result.cookie)).data.user,null);
  env.DB.sqlite.close();
});
test('two devices share progress, retries are idempotent, stale writes cannot overwrite, accounts stay private',async()=>{
  const env=environment(),first=await call(env,'/api/auth/register','POST',{username:'person_one',password}),second=await call(env,'/api/auth/login','POST',{username:'person_one',password}),other=await call(env,'/api/auth/register','POST',{username:'person_two',password});
  const state={...emptyStudyState(),dailyGoal:20,bookmarks:['nlkt-321-q01'],updatedAt:Date.now()},mutationId=crypto.randomUUID();
  const saved=await call(env,'/api/progress','PUT',{state,catalog:null,revision:0,mutationId},first.cookie);assert.equal(saved.data.revision,1);
  const loaded=await call(env,'/api/progress','GET',undefined,second.cookie);assert.deepEqual(loaded.data.state,state);
  assert.equal((await call(env,'/api/progress','PUT',{state,catalog:null,revision:0,mutationId},first.cookie)).data.revision,1);
  const conflict=await call(env,'/api/progress','PUT',{state:{...state,dailyGoal:30},catalog:null,revision:0,mutationId:crypto.randomUUID()},second.cookie);assert.equal(conflict.response.status,409);assert.equal(conflict.data.conflict.state.dailyGoal,20);
  assert.equal((await call(env,'/api/progress','GET',undefined,other.cookie)).data.state,null);
  assert.equal((await call(env,'/api/progress','GET')).response.status,401);
  const bad=await call(env,'/api/progress','PUT',{state:{version:1},catalog:null,revision:1,mutationId:crypto.randomUUID()},first.cookie);assert.equal(bad.response.status,400);
  env.DB.sqlite.close();
});
test('only explicitly bootstrapped admin can publish shared exams; everyone can read them',async()=>{
  const env=environment(),learner=await call(env,'/api/auth/register','POST',{username:'someone',password});
  const catalog=JSON.parse(readFileSync('public/data/de-321.json','utf8'));
  assert.equal((await call(env,'/api/library','POST',{catalog,revision:0},learner.cookie)).response.status,403);
  assert.equal((await call(env,'/api/auth/setup','POST',{username:'manager',password,setupToken:'wrong'})).response.status,403);
  const admin=await call(env,'/api/auth/setup','POST',{username:'manager',password,setupToken:env.ADMIN_SETUP_TOKEN});assert.equal(admin.data.user.role,'admin');
  assert.equal((await call(env,'/api/auth/setup','POST',{username:'manager2',password,setupToken:env.ADMIN_SETUP_TOKEN})).response.status,403);
  const published=await call(env,'/api/library','POST',{catalog,revision:0},admin.cookie);assert.equal(published.response.status,200);
  const publicRead=await call(env,'/api/library');assert.equal(publicRead.data.catalog.subjects[0].chapters[0].sets[0].questions.length,50);
  assert.equal((await call(env,'/api/library','POST',{catalog,revision:0},admin.cookie)).response.status,409);
  env.DB.sqlite.close();
});
test('password changes invalidate older device sessions and preserve current login',async()=>{
  const env=environment(),first=await call(env,'/api/auth/register','POST',{username:'person',password}),second=await call(env,'/api/auth/login','POST',{username:'person',password});
  const changed=await call(env,'/api/auth/password','POST',{currentPassword:password,newPassword:password+'-changed'},first.cookie);assert.equal(changed.response.status,200);
  assert.equal((await call(env,'/api/auth/me','GET',undefined,second.cookie)).data.user,null);
  assert.equal((await call(env,'/api/auth/me','GET',undefined,changed.cookie)).data.user.username,'person');env.DB.sqlite.close();
});
test('only the configured Site owner can bootstrap admin through platform identity',async()=>{
  const env={...environment(),ADMIN_SETUP_TOKEN:'',ADMIN_OWNER_EMAIL:'owner@example.com'};
  const anonymous=await call(env,'/api/auth/setup-info');assert.equal(anonymous.data.canSetup,false);assert.equal(anonymous.data.ownerSignInEnabled,true);
  const denied=await call(env,'/api/auth/setup','POST',{username:'pretender',password});assert.equal(denied.response.status,403);
  const headers={'Content-Type':'application/json','X-Loopi-Request':'1',Origin:origin,'oai-authenticated-user-id':'trusted-platform-owner','oai-authenticated-user-email':'owner@example.com'};
  const configured=await worker.fetch(new Request(origin+'/api/auth/setup',{method:'POST',headers,body:JSON.stringify({username:'site_owner',password})}),env as unknown as Parameters<typeof worker.fetch>[1]);
  assert.equal(configured.status,200);assert.equal((await configured.json()).user.role,'admin');
  assert.equal(env.DB.sqlite.prepare('SELECT platform_user_id FROM site_owner').get()!.platform_user_id,'trusted-platform-owner');
  const after=await call(env,'/api/auth/setup-info');assert.equal(after.data.configured,true);assert.equal(after.data.canSetup,false);env.DB.sqlite.close();
});
