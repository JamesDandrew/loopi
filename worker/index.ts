import {scrypt,randomBytes,createHash,timingSafeEqual} from 'node:crypto';
import {Buffer} from 'node:buffer';
import {parseCatalog,mergeCatalogs} from '../src/lib/catalog';
import {parseStudyState} from '../src/lib/storage';
import baselineCatalog from '../public/data/catalog.json';
import baselineKnowledge from '../public/data/knowledge.json';
import {knowledgeCatalog,type KnowledgeData} from '../src/lib/knowledge';
import type {Catalog} from '../src/lib/types';

interface Statement {bind(...args:unknown[]):Statement; first<T=Record<string,unknown>>():Promise<T|null>; run():Promise<{meta:{changes:number}}>;}
interface Database {prepare(sql:string):Statement;batch(statements:Statement[]):Promise<{meta:{changes:number}}[]>;}
interface Env {DB:Database;ASSETS:{fetch(request:Request):Promise<Response>};ADMIN_SETUP_TOKEN?:string;ADMIN_OWNER_EMAIL?:string;}
type User={id:string;username:string;role:'learner'|'admin'};
type StoredUser=User&{password_hash:string;salt:string};
class ApiError extends Error {constructor(public status:number,message:string){super(message)}}
const COOKIE='__Host-loopi-session',TTL=30*86400,MAX_BODY=16*1024*1024;
const json=(value:unknown,status=200,headers:Record<string,string>={})=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff','Vary':'Cookie',...headers}});
const digest=(value:string)=>createHash('sha256').update(value).digest('hex');
const now=()=>Math.floor(Date.now()/1000);
function isSiteOwner(request:Request,env:Env){const id=request.headers.get('oai-authenticated-user-id'),email=request.headers.get('oai-authenticated-user-email');return !!id&&!!email&&!!env.ADMIN_OWNER_EMAIL&&email.trim().toLowerCase()===env.ADMIN_OWNER_EMAIL.trim().toLowerCase();}
let baseline:Catalog|undefined;
function validateAgainstPublished(catalog:Catalog){baseline??=mergeCatalogs(parseCatalog(baselineCatalog),knowledgeCatalog(baselineKnowledge as unknown as KnowledgeData));mergeCatalogs(baseline,catalog);}
function passwordHash(password:string,salt:string):Promise<string>{return new Promise((resolve,reject)=>scrypt(password,salt,64,{N:16384,r:8,p:5,maxmem:32*1024*1024},(error,key)=>error?reject(error):resolve(key.toString('hex'))));}
function equal(a:string,b:string){const first=Buffer.from(a),second=Buffer.from(b);return first.length===second.length&&timingSafeEqual(first,second);}
function credentials(body:Record<string,unknown>){
  const username=typeof body.username==='string'?body.username.trim():'';
  const password=typeof body.password==='string'?body.password:'';
  if(!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{2,31}$/.test(username))throw new ApiError(400,'Tên đăng nhập gồm 3–32 ký tự: chữ không dấu, số, dấu chấm, gạch dưới hoặc gạch ngang.');
  if(password.length<12||password.length>128)throw new ApiError(400,'Mật khẩu cần từ 12 đến 128 ký tự.');
  return {username,key:username.toLowerCase(),password};
}
async function bodyOf(request:Request,max=MAX_BODY){
  if(!request.headers.get('content-type')?.startsWith('application/json'))throw new ApiError(415,'Yêu cầu dữ liệu JSON.');
  if(Number(request.headers.get('content-length'))>max)throw new ApiError(413,'Dữ liệu quá lớn.');
  const reader=request.body?.getReader();if(!reader)throw new ApiError(400,'Thiếu dữ liệu.');
  let size=0;const chunks:Uint8Array[]=[];
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw new ApiError(413,'Dữ liệu quá lớn.')}chunks.push(value)}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length}
  try{const value=JSON.parse(new TextDecoder().decode(bytes));if(!value||typeof value!=='object'||Array.isArray(value))throw Error();return value as Record<string,unknown>;}catch{throw new ApiError(400,'Không đọc được dữ liệu JSON.')}
}
function cookieToken(request:Request){return request.headers.get('cookie')?.split(';').map(s=>s.trim()).find(s=>s.startsWith(COOKIE+'='))?.slice(COOKIE.length+1)??'';}
const cookie=(token:string,age=TTL)=>`${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`;
async function currentUser(request:Request,env:Env):Promise<User|null>{
  const token=cookieToken(request);if(!/^[0-9a-f]{64}$/.test(token))return null;
  return env.DB.prepare('SELECT u.id,u.username,u.role FROM login_sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?').bind(digest(token),now()).first<User>();
}
async function requireUser(request:Request,env:Env){const user=await currentUser(request,env);if(!user)throw new ApiError(401,'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại để tiếp tục đồng bộ.');return user;}
async function newSession(env:Env,user:User){const token=randomBytes(32).toString('hex');await env.DB.prepare('INSERT INTO login_sessions(token_hash,user_id,expires_at) VALUES(?,?,?)').bind(digest(token),user.id,now()+TTL).run();return json({user},200,{'Set-Cookie':cookie(token)});}
async function rateLimit(request:Request,env:Env,key:string){
  const bucket=Math.floor(now()/600),ip=request.headers.get('cf-connecting-ip')??'local';
  for(const [identifier,limit] of [[`ip:${ip}`,60],[`account:${key}`,15]] as const){
    const id=digest(`${identifier}:${bucket}`);
    const row=await env.DB.prepare('INSERT INTO auth_limits(id,attempts,expires_at) VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET attempts=attempts+1 RETURNING attempts').bind(id,(bucket+2)*600).first<{attempts:number}>();
    if(row&&row.attempts>limit)throw new ApiError(429,'Bạn thử quá nhiều lần. Hãy đợi khoảng 10 phút rồi thử lại.');
  }
  await env.DB.prepare('DELETE FROM auth_limits WHERE expires_at<?').bind(now()).run();
  await env.DB.prepare('DELETE FROM login_sessions WHERE expires_at<?').bind(now()).run();
}
function snapshot(body:Record<string,unknown>){
  try{const catalog=body.catalog===null?null:parseCatalog(body.catalog);if(catalog)validateAgainstPublished(catalog);return {state:parseStudyState(body.state),catalog}}catch(error){throw new ApiError(400,(error as Error).message)}
}
async function progress(env:Env,id:string){const row=await env.DB.prepare('SELECT snapshot,revision FROM learner_progress WHERE user_id=?').bind(id).first<{snapshot:string;revision:number}>();return row?{...JSON.parse(row.snapshot),revision:row.revision}:{state:null,catalog:null,revision:0};}

export async function api(request:Request,env:Env){
  const url=new URL(request.url),path=url.pathname;
  if(!['GET','POST','PUT'].includes(request.method))throw new ApiError(405,'Phương thức không được hỗ trợ.');
  if(request.method!=='GET'&&(request.headers.get('origin')!==url.origin||request.headers.get('x-loopi-request')!=='1'))throw new ApiError(403,'Yêu cầu không đến từ website này.');
  if(!env.DB)throw new ApiError(503,'Dịch vụ tài khoản chưa được bật. Bạn vẫn có thể học ở chế độ khách.');
  if(path==='/api/auth/me'&&request.method==='GET')return json({user:await currentUser(request,env)});
  if(path==='/api/auth/setup-info'&&request.method==='GET'){
    const configured=!!await env.DB.prepare('SELECT user_id FROM site_owner WHERE id=1').first();
    return json({configured,ownerSignInEnabled:!!env.ADMIN_OWNER_EMAIL,canSetup:!configured&&isSiteOwner(request,env)});
  }
  if(['/api/auth/register','/api/auth/login','/api/auth/setup'].includes(path)&&request.method==='POST'){
    const body=await bodyOf(request,8192),{username,key,password}=credentials(body);await rateLimit(request,env,key);
    if(path==='/api/auth/login'){
      const user=await env.DB.prepare('SELECT id,username,role,password_hash,salt FROM users WHERE username_key=?').bind(key).first<StoredUser>();
      const hash=await passwordHash(password,user?.salt??'loopi-nonexistent-account-salt');
      if(!user||!equal(hash,user.password_hash))throw new ApiError(401,'Tên đăng nhập hoặc mật khẩu chưa đúng.');
      return newSession(env,{id:user.id,username:user.username,role:user.role});
    }
    const admin=path.endsWith('/setup');
    const setupTokenValid=!!env.ADMIN_SETUP_TOKEN&&typeof body.setupToken==='string'&&equal(digest(body.setupToken),digest(env.ADMIN_SETUP_TOKEN));
    if(admin&&!isSiteOwner(request,env)&&!setupTokenValid)throw new ApiError(403,'Hãy xác nhận tài khoản ChatGPT sở hữu website trước khi tạo quản trị viên.');
    const id=crypto.randomUUID(),salt=randomBytes(24).toString('hex'),hash=await passwordHash(password,salt);
    const existing=await env.DB.prepare('SELECT id FROM users WHERE username_key=?').bind(key).first();if(existing)throw new ApiError(409,'Tên đăng nhập đã được sử dụng.');
    try{
      if(admin){
        const result=await env.DB.batch([
          env.DB.prepare("INSERT INTO users(id,username,username_key,password_hash,salt,role,created_at) SELECT ?,?,?,?,?, 'admin',? WHERE NOT EXISTS(SELECT 1 FROM site_owner WHERE id=1)").bind(id,username,key,hash,salt,now()),
          env.DB.prepare('INSERT INTO site_owner(id,user_id,platform_user_id) SELECT 1,id,? FROM users WHERE id=?').bind(isSiteOwner(request,env)?request.headers.get('oai-authenticated-user-id'):null,id),
        ]);if(result[0].meta.changes!==1)throw new ApiError(403,'Tài khoản quản trị đã được thiết lập.');
      }else await env.DB.prepare("INSERT INTO users(id,username,username_key,password_hash,salt,role,created_at) VALUES(?,?,?,?,?,'learner',?)").bind(id,username,key,hash,salt,now()).run();
    }catch(error){if(error instanceof ApiError)throw error;if(/UNIQUE|constraint/i.test(String(error)))throw new ApiError(409,'Tên đăng nhập đã có hoặc quản trị đã được thiết lập.');throw error;}
    return newSession(env,{id,username,role:admin?'admin':'learner'});
  }
  if(path==='/api/auth/logout'&&request.method==='POST'){
    await env.DB.prepare('DELETE FROM login_sessions WHERE token_hash=?').bind(digest(cookieToken(request))).run();return json({ok:true},200,{'Set-Cookie':cookie('',0)});
  }
  if(path==='/api/auth/password'&&request.method==='POST'){
    const user=await requireUser(request,env),body=await bodyOf(request,8192);await rateLimit(request,env,user.id);
    const old=await env.DB.prepare('SELECT salt,password_hash FROM users WHERE id=?').bind(user.id).first<{salt:string;password_hash:string}>();
    if(typeof body.currentPassword!=='string'||body.currentPassword.length>128||!old||!equal(await passwordHash(body.currentPassword,old.salt),old.password_hash))throw new ApiError(400,'Mật khẩu hiện tại chưa đúng.');
    const {password}=credentials({username:user.username,password:body.newPassword}),salt=randomBytes(24).toString('hex'),hash=await passwordHash(password,salt);
    await env.DB.batch([env.DB.prepare('UPDATE users SET password_hash=?,salt=? WHERE id=?').bind(hash,salt,user.id),env.DB.prepare('DELETE FROM login_sessions WHERE user_id=?').bind(user.id)]);return newSession(env,user);
  }
  if(path==='/api/library'&&request.method==='GET'){
    const row=await env.DB.prepare("SELECT document,revision FROM shared_library WHERE id='main'").first<{document:string;revision:number}>();return json({catalog:row?JSON.parse(row.document):null,revision:row?.revision??0});
  }
  if(path==='/api/library'&&request.method==='POST'){
    const user=await requireUser(request,env);if(user.role!=='admin')throw new ApiError(403,'Chỉ quản trị viên có thể cập nhật thư viện chung.');
    const body=await bodyOf(request,8*1024*1024);let incoming;try{incoming=parseCatalog(body.catalog)}catch(error){throw new ApiError(400,(error as Error).message)}
    const row=await env.DB.prepare("SELECT document,revision FROM shared_library WHERE id='main'").first<{document:string;revision:number}>();
    if(body.revision!==(row?.revision??0))throw new ApiError(409,'Thư viện vừa được cập nhật. Hãy tải lại và nhập lại file.');
    let merged;try{merged=row?mergeCatalogs(JSON.parse(row.document),incoming):incoming;validateAgainstPublished(merged)}catch(error){throw new ApiError(400,(error as Error).message)}
    const encoded=JSON.stringify(merged);if(new TextEncoder().encode(encoded).length>1800000)throw new ApiError(413,'Phần đề bổ sung trên mạng vượt 1,8 MB. Hãy chia thành bản phát hành dữ liệu mới.');
    const result=row?await env.DB.prepare("UPDATE shared_library SET document=?,revision=revision+1,updated_at=? WHERE id='main' AND revision=?").bind(encoded,now(),row.revision).run():await env.DB.prepare("INSERT INTO shared_library(id,document,revision,updated_at) VALUES('main',?,1,?) ON CONFLICT(id) DO NOTHING").bind(encoded,now()).run();
    if(result.meta.changes!==1)throw new ApiError(409,'Thư viện vừa được cập nhật. Hãy tải lại và nhập lại file.');return json({catalog:merged,revision:(row?.revision??0)+1});
  }
  if(path==='/api/progress'){
    const user=await requireUser(request,env);
    if(request.method==='GET')return json(await progress(env,user.id));
    if(request.method==='PUT'){
      const body=await bodyOf(request),data=snapshot(body);
      if(!Number.isInteger(body.revision)||Number(body.revision)<0||typeof body.mutationId!=='string'||!/^[a-zA-Z0-9-]{16,100}$/.test(body.mutationId))throw new ApiError(400,'Phiên bản đồng bộ không hợp lệ.');
      const receipt=await env.DB.prepare('SELECT revision FROM sync_receipts WHERE user_id=? AND mutation_id=?').bind(user.id,body.mutationId).first<{revision:number}>();if(receipt)return json({revision:receipt.revision});
      const revision=Number(body.revision),encoded=JSON.stringify(data);
      if(new TextEncoder().encode(encoded).length>1800000)throw new ApiError(413,'Bản đồng bộ vượt 1,8 MB. Hãy xuất sao lưu rồi giảm thư viện cá nhân trước khi đồng bộ.');
      const result=await env.DB.batch([
        revision===0?env.DB.prepare('INSERT INTO learner_progress(user_id,snapshot,revision,mutation_id,updated_at) VALUES(?,?,1,?,?) ON CONFLICT(user_id) DO NOTHING').bind(user.id,encoded,body.mutationId,now()):env.DB.prepare('UPDATE learner_progress SET snapshot=?,revision=revision+1,mutation_id=?,updated_at=? WHERE user_id=? AND revision=?').bind(encoded,body.mutationId,now(),user.id,revision),
        env.DB.prepare('INSERT INTO sync_receipts(user_id,mutation_id,revision,created_at) SELECT user_id,mutation_id,revision,? FROM learner_progress WHERE user_id=? AND mutation_id=? ON CONFLICT(user_id,mutation_id) DO NOTHING').bind(now(),user.id,body.mutationId),
      ]);
      if(result[0].meta.changes!==1){const duplicate=await env.DB.prepare('SELECT revision FROM sync_receipts WHERE user_id=? AND mutation_id=?').bind(user.id,body.mutationId).first<{revision:number}>();if(duplicate)return json({revision:duplicate.revision});return json({error:'Có tiến độ mới trên thiết bị khác. Hãy chọn bản muốn tiếp tục.',conflict:await progress(env,user.id)},409);}
      return json({revision:revision+1});
    }
  }
  throw new ApiError(404,'Không tìm thấy chức năng này.');
}

export default {async fetch(request:Request,env:Env){
  const url=new URL(request.url);
  try{
    if(url.pathname.startsWith('/api/'))return await api(request,env);
    const response=await env.ASSETS.fetch(request),headers=new Headers(response.headers);
    headers.set('X-Content-Type-Options','nosniff');headers.set('Referrer-Policy','same-origin');headers.set('X-Frame-Options','SAMEORIGIN');
    if(url.pathname==='/'||url.pathname==='/sw.js'||url.pathname.startsWith('/data/'))headers.set('Cache-Control','no-cache');
    return new Response(response.body,{status:response.status,headers});
  }catch(error){if(error instanceof ApiError)return json({error:error.message},error.status);console.error('Loopi API failure',url.pathname,(error as Error).name);return json({error:'Chưa kết nối được dịch vụ. Tiến độ trên thiết bị vẫn được giữ; hãy thử lại sau.'},503);}
}};
