// R05 LOCAL trusted gateway. No writes on startup. All writes require authenticated UI commands.
import http from 'node:http';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {initializeApp,cert} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore,FieldValue} from 'firebase-admin/firestore';
import {emptyPrivate,emptyShared} from '../web/src/lib/finance-ledger.js';
import {transitionR05,validateCommand} from '../web/src/lib/finance-r05-model.js';
import {todayISO} from '../web/src/lib/date.js';
const args=process.argv.slice(2);
if(args.length!==1||!['--cloud','--emulator'].includes(args[0]))throw Error('Usage: npm run finance:r05 -- --cloud | --emulator');
const emu=args[0]==='--emulator',projectId=emu?'demo-theloveofus':'theloveofus-6b8e1';
const localConfig=JSON.parse(readFileSync(new URL('../.local/finance-r05.json',import.meta.url),'utf8'));
const policy=JSON.parse(readFileSync(new URL('../config/app.config.json',import.meta.url),'utf8')).finance.r05;
const categories=JSON.parse(readFileSync(new URL('../config/categories.json',import.meta.url),'utf8'));
const {members,custodian}=localConfig[emu?'emulator':'cloud']??{};
const uidOK=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(v)&&!['__proto__','constructor','prototype'].includes(v);
if(!Array.isArray(members)||members.length!==2||new Set(members).size!==2||!members.every(uidOK)||!members.includes(custodian))throw Error('Cấu hình .local/finance-r05.json: cần đúng 2 UID và UID người giữ tiền');
if(emu){process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8080';process.env.FIREBASE_AUTH_EMULATOR_HOST='127.0.0.1:9099';}
else if(process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Cloud không được dùng biến môi trường Emulator');
let credential;
if(!emu){const keyPath=process.env.GOOGLE_APPLICATION_CREDENTIALS;if(!keyPath)throw Error('Cần GOOGLE_APPLICATION_CREDENTIALS trỏ đến service account JSON ngoài repo');const key=JSON.parse(readFileSync(keyPath,'utf8'));if(key.type!=='service_account'||key.project_id!==projectId)throw Error('Service account phải thuộc project Cloud đúng');credential=cert(key);}
const app=initializeApp({projectId,...(credential?{credential}:{})}),auth=getAuth(app),db=getFirestore(app);
const privateRef=uid=>db.collection('finance_private').doc(uid),sharedRef=db.collection('finance_shared').doc('main');
const memberRef=uid=>db.collection('members').doc(uid);
const cmdRef=(uid,id)=>db.collection('finance_commands').doc(uid).collection('entries').doc(id);
const hash=cmd=>createHash('sha256').update(JSON.stringify(Object.fromEntries(Object.entries(cmd).sort(([a],[b])=>a.localeCompare(b))))).digest('hex');
class ApiError extends Error{constructor(status,message){super(message);this.status=status;}}
function requireMember(doc){if(!doc.exists||doc.data().active!==true)throw new ApiError(403,'Membership không hoạt động');}
function readState(a,b,uid){const p=a.exists?a.data():emptyPrivate(uid),s=b.exists?b.data():emptyShared();if(p.owner!==uid||!Array.isArray(s.members)||!s.members.every(x=>members.includes(x))||(s.custodian&&s.custodian!==custodian))throw new ApiError(409,'Sổ không khớp cấu hình hai thành viên');return {privateState:p,sharedState:s};}
async function authorize(req){const m=/^Bearer (\S+)$/.exec(req.headers.authorization??'');if(!m)throw new ApiError(401,'Cần đăng nhập Firebase');let token;try{token=await auth.verifyIdToken(m[1],true);}catch{throw new ApiError(401,'Firebase ID token không hợp lệ hoặc đã thu hồi');}if(!members.includes(token.uid))throw new ApiError(403,'Không thuộc hai UID đã cấu hình');return token.uid;}
async function body(req){const chunks=[];let n=0;for await(const c of req){n+=c.length;if(n>policy.max_request_bytes)throw new ApiError(413,'Request quá lớn');chunks.push(c);}try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw new ApiError(400,'JSON không hợp lệ');}}
const origins=new Set([`http://localhost:${policy.web_port}`,`http://127.0.0.1:${policy.web_port}`]);
const server=http.createServer(async(req,res)=>{
 const origin=req.headers.origin;if(!origins.has(origin)){res.writeHead(403);res.end();return;}
 res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Vary','Origin');res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('X-Content-Type-Options','nosniff');
 const send=(status,data)=>{res.writeHead(status);res.end(JSON.stringify(data));};
 if(req.method==='OPTIONS'){res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type');res.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS');res.writeHead(204);res.end();return;}
 try{
  const uid=await authorize(req);
  if(req.method==='GET'&&req.url==='/finance/snapshot'){
    const result=await db.runTransaction(async tx=>{const [m,a,b]=await tx.getAll(memberRef(uid),privateRef(uid),sharedRef);requireMember(m);return readState(a,b,uid);},{readOnly:true});
    return send(200,{...result,environment:emu?'emulator':'cloud',canCustody:uid===custodian});
  }
  if(req.method==='POST'&&req.url==='/finance/execute'){
   const cmd=await body(req),today=todayISO();try{validateCommand(cmd,categories,today);}catch(e){throw new ApiError(400,e.message);}
   const result=await db.runTransaction(async tx=>{
    const receipt=cmdRef(uid,cmd.id);const [m,a,b,r]=await tx.getAll(memberRef(uid),privateRef(uid),sharedRef,receipt);requireMember(m);
    if(r.exists){if(r.data().fingerprint!==hash(cmd))throw new ApiError(409,'ID lệnh đã sử dụng cho nội dung khác');return {id:cmd.id,replayed:true};}
    const state=readState(a,b,uid);let next;try{next=transitionR05(state.privateState,state.sharedState,uid,cmd,{members,custodian,categories,today,maxStateBytes:policy.max_state_bytes});}catch(e){throw new ApiError(400,e.message);}
    if(JSON.stringify(next.privateState)!==JSON.stringify(state.privateState))tx.set(privateRef(uid),next.privateState);
    if(JSON.stringify(next.sharedState)!==JSON.stringify(state.sharedState))tx.set(sharedRef,next.sharedState);
    tx.create(receipt,{fingerprint:hash(cmd),created_at:FieldValue.serverTimestamp()});return {id:cmd.id,replayed:false};
   });return send(200,result);
  }
  return send(404,{error:'Không tìm thấy API'});
 }catch(e){const status=e instanceof ApiError?e.status:500;if(status===500)console.error('R05 backend error:',e.code??e.name);return send(status,{error:status===500?'Backend không thể xác nhận kết quả. Làm mới sổ trước khi thử lại.':e.message});}
});
server.requestTimeout=30000;server.headersTimeout=15000;server.listen(policy.api_port,'127.0.0.1',()=>console.log(`Finance R05 ${projectId} — http://127.0.0.1:${policy.api_port} (local only; no startup writes)`));
