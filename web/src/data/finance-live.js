// Real pilot. Never falls back to demo data. UID comes only from Firebase Auth.
import {spendable,summarize} from '../lib/finance-calc.js';
const C={account:'finance_accounts',fund:'finance_funds',bill:'finance_bills',tx:'finance_transactions',share:'finance_shared_entries'};
const check=(ok,msg)=>{if(!ok)throw new Error(msg);};
const money=(n,positive=false)=>{check(Number.isSafeInteger(n)&&n>=(positive?1:0),'Số tiền VND không hợp lệ');return n;};
const nameOf=s=>{s=String(s??'').trim();check(s.length>0&&s.length<=120,'Tên phải từ 1–120 ký tự');return s;};
const dateOK=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const scopeOK=s=>check(['personal','shared'].includes(s),'Không gian không hợp lệ');
export function prepareEntry(input,account,uid,categories,timestamp){
  check(account&& (account.scope==='shared'||account.owner===uid),'Không có quyền dùng tài khoản');
  check(['income','expense'].includes(input.type),'Loại giao dịch không hợp lệ');
  check(categories[input.type]?.some(c=>c.id===input.category),'Danh mục không hợp lệ');
  check(dateOK(input.date),'Ngày không hợp lệ');
  check(['private','shared'].includes(input.visibility),'Hiển thị không hợp lệ');
  check(account.scope!=='shared'||input.visibility==='shared','Tài khoản chung phải chia sẻ');
  const note=String(input.note??'').trim();check(note.length<=500,'Ghi chú tối đa 500 ký tự');
  const amount=money(input.amount,true), balance=money(account.balance+(input.type==='income'?amount:-amount));
  const shared={owner:uid,type:input.type,amount,category:input.category,date:input.date,month:input.date.slice(0,7),note,created_at:timestamp};
  return {balance,entry:{...shared,scope:account.scope,visibility:input.visibility,account_id:input.account_id},projection:account.scope==='personal'&&input.visibility==='shared'?shared:null};
}
// Reverse exactly one original entry. No account metadata or opening balance changes.
export function prepareDeletion(entry,account,uid){
  check(entry&&entry.owner===uid,'Chỉ người tạo được xóa giao dịch');
  check(account&&account.scope===entry.scope&&(account.scope==='shared'||account.owner===uid),'Không có quyền dùng tài khoản');
  check(['income','expense'].includes(entry.type),'Loại giao dịch không hợp lệ');
  const amount=money(entry.amount,true);
  const balance=money(account.balance+(entry.type==='expense'?amount:-amount));
  return {balance,projection:entry.scope==='personal'&&entry.visibility==='shared'};
}
export async function createLiveFinanceDataSource(config,deps){
  const client=deps?.client??await (await import('../lib/firebase-client.js')).getFirebaseClient();
  check((client.mode==='cloud'&&client.projectId==='theloveofus-6b8e1')||(client.mode==='emulator'&&client.projectId==='demo-theloveofus'),'Sai Firebase project');
  const uid=client.auth.currentUser?.uid;check(uid,'Cần đăng nhập');
  const sdk=deps?.sdk??await import('https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js');
  const {db}=client;
  const {collection,doc,query,where,getDocsFromServer,runTransaction,setDoc,updateDoc,serverTimestamp,arrayUnion}=sdk;
  const ref=(kind,id)=>doc(db,C[kind],id);
  const newRef=kind=>doc(collection(db,C[kind]));
  function session(){check(client.auth.currentUser?.uid===uid,'Phiên đăng nhập đã thay đổi');}
  async function list(kind,scope){session();scopeOK(scope);const q=query(collection(db,C[kind]),where('scope','==',scope),...(scope==='personal'?[where('owner','==',uid)]:[]));return (await getDocsFromServer(q)).docs.map(d=>({...d.data(),id:d.id}));}
  async function transactions(scope,month){const own=await list('tx',scope);let rows=own;if(scope==='shared'){session();const p=await getDocsFromServer(collection(db,C.share));rows=[...own,...p.docs.map(d=>({...d.data(),id:d.id,visibility:'shared',scope:'personal',projection:true}))];}return rows.filter(t=>t.month===month).map(t=>({...t,paid_by:t.owner}));}
  async function view(scope,month,today,days){const [accounts,funds,bills,txs]=await Promise.all([list('account',scope),list('fund',scope),list('bill',scope),transactions(scope,month)]);return {accounts,funds,bills,transactions:txs,summary:summarize(txs),totals:spendable(accounts,bills,today,days)};}
  async function saveTransaction(input){session();const aRef=ref('account',input.account_id);const tRef=newRef('tx');const sRef=ref('share',tRef.id);
    await runTransaction(db,async tx=>{session();const snap=await tx.get(aRef);check(snap.exists(),'Tài khoản không tồn tại');const result=prepareEntry(input,snap.data(),uid,config.categories,serverTimestamp());tx.update(aRef,{balance:result.balance,last_entry:tRef.id});tx.set(tRef,result.entry);if(result.projection)tx.set(sRef,result.projection);});return {id:tRef.id};}
  async function deleteTransaction(id){
    session();check(typeof id==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(id),'ID không hợp lệ');
    const tRef=ref('tx',id),sRef=ref('share',id);
    await runTransaction(db,async tx=>{
      session();const t=await tx.get(tRef);check(t.exists(),'Giao dịch đã bị xóa hoặc không tồn tại');
      const entry=t.data();check(entry.owner===uid,'Chỉ người tạo được xóa giao dịch');
      const aRef=ref('account',entry.account_id),a=await tx.get(aRef);check(a.exists(),'Tài khoản không tồn tại');
      const result=prepareDeletion(entry,a.data(),uid);
      tx.update(aRef,{balance:result.balance,last_entry:id});tx.delete(tRef);
      if(result.projection)tx.delete(sRef);
    });return {id};
  }
  async function saveItem(kind,input,id){session();scopeOK(input.scope);const name=nameOf(input.name);
    if(kind==='account'){check(['cash','bank','ewallet'].includes(input.kind),'Loại tài khoản không hợp lệ');if(id)return updateDoc(ref(kind,id),{name,kind:input.kind});const opening_balance=money(input.balance);return setDoc(newRef(kind),{owner:uid,scope:input.scope,name,kind:input.kind,opening_balance,balance:opening_balance,last_entry:'',created_at:serverTimestamp()});}
    if(kind==='fund'){check(['bill','spending','saving','date'].includes(input.kind),'Loại quỹ không hợp lệ');const target_amount=money(input.target_amount??0);if(id)return updateDoc(ref(kind,id),{name,kind:input.kind,target_amount});return setDoc(newRef(kind),{owner:uid,scope:input.scope,name,kind:input.kind,reserved_amount:money(input.reserved_amount),target_amount,created_at:serverTimestamp()});}
    check(kind==='bill'&&!id,'Loại thao tác không hợp lệ');check(['none','monthly'].includes(input.recurrence)&&dateOK(input.due_date),'Hạn thanh toán không hợp lệ');const due_day=Number(input.due_date.slice(8));return setDoc(newRef(kind),{owner:uid,scope:input.scope,name,amount:money(input.amount,true),recurrence:input.recurrence,due_date:input.due_date,due_day,paid_months:[],created_at:serverTimestamp()});
  }
  async function markPaid(id,month){session();check(/^\d{4}-\d{2}$/.test(month),'Kỳ không hợp lệ');return updateDoc(ref('bill',id),{paid_months:arrayUnion(month)});}
  return {mode:'live',environment:client.mode,uid,view,saveTransaction,deleteTransaction,saveItem,markPaid,
    listAccounts:()=>list('account','personal'),listFunds:()=>list('fund','personal'),listBills:()=>list('bill','personal'),listTransactions:({month})=>transactions('personal',month),getMonthlySummary:async month=>summarize(await transactions('personal',month)),addTransaction:saveTransaction};
}
