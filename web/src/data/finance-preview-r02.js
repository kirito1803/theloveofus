// Synthetic R02 workspace, separate from R01 seed and Firestore. No persistence.
import { spendable, summarize } from '../lib/finance-calc.js';
const clone = structuredClone;
const actors = ['u1', 'u2'];
const scopes = ['personal', 'shared'];
const requireValue = (ok, message) => { if (!ok) throw new Error(message); };
const money = (n, positive = false) => { if (!Number.isSafeInteger(n) || (positive ? n <= 0 : n < 0)) throw new TypeError('Số tiền VND không hợp lệ'); return n; };
const nameOf = value => { const s = String(value ?? '').trim(); requireValue(s, 'Cần nhập tên'); return s; };
const dateOK = date => /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10) === date;
export function createFinancePreview({accounts, funds, bills, transactions}) {
  // Explicit synthetic assignments for UI review; never a migration of real data.
  accounts = clone(accounts).map((a,i) => ({...a, owner:'u1', scope:i===0?'personal':'shared'}));
  funds = clone(funds).map((f,i) => ({...f, owner:'u1', scope:i===2?'personal':'shared'}));
  bills = clone(bills).map(b => ({...b, scope:'shared'}));
  transactions = clone(transactions).map(t => ({...t, owner:t.paid_by, scope:['groceries','date'].includes(t.category)?'shared':'personal', visibility:['groceries','date'].includes(t.category)?'shared':'private', fixture:true}));
  let seq = 0;
  const validActor = a => requireValue(actors.includes(a), 'Thành viên mẫu không hợp lệ');
  const validScope = s => requireValue(scopes.includes(s), 'Phạm vi không hợp lệ');
  const visible = (a,scope,row) => row.scope===scope && (scope==='shared'||row.owner===a);
  const canUse = (a,row) => row && (row.scope==='shared'||row.owner===a);
  const findAccount = id => accounts.find(a => a.id===id);
  const delta = t => t.type==='income'?t.amount:-t.amount;
  function applyChanges(changes) {
    const next = new Map();
    for (const [a,d] of changes) { requireValue(a,'Không tìm thấy tài khoản'); const n=(next.get(a)??a.balance)+d; requireValue(Number.isSafeInteger(n),'Số dư vượt giới hạn'); next.set(a,n); }
    for (const n of next.values()) requireValue(n>=0,'Số dư không đủ');
    for (const [a,n] of next) a.balance=n;
  }
  function validateTx(actor,input,categories) {
    validActor(actor); money(input.amount,true);
    requireValue(['expense','income'].includes(input.type),'Chỉ hỗ trợ thu và chi');
    requireValue(dateOK(input.date),'Ngày không hợp lệ');
    requireValue(categories[input.type]?.some(c=>c.id===input.category),'Danh mục không hợp lệ');
    const a=findAccount(input.account_id); requireValue(canUse(actor,a),'Tài khoản không khả dụng');
    requireValue(['private','shared'].includes(input.visibility),'Chế độ chia sẻ không hợp lệ');
    requireValue(a.scope!=='shared'||input.visibility==='shared','Giao dịch tài khoản chung phải được chia sẻ');
    return {amount:input.amount,type:input.type,category:input.category,date:input.date,month:input.date.slice(0,7),account_id:a.id,note:String(input.note??'').trim(),owner:actor,paid_by:actor,scope:a.scope,visibility:input.visibility,source:'web'};
  }
  function saveItem(actor,input,id,kind) {
    validActor(actor); validScope(input.scope);
    const rows=kind==='account'?accounts:funds;
    const old=id?rows.find(r=>r.id===id):null;
    if(id) requireValue(old&&old.owner===actor,'Chỉ chủ sở hữu được sửa');
    if(old) requireValue(old.scope===input.scope,'Chưa hỗ trợ đổi phạm vi');
    const kinds=kind==='account'?['cash','bank','ewallet']:['bill','spending','saving','date'];
    requireValue(kinds.includes(input.kind),'Loại không hợp lệ');
    const item={id:old?.id??`r02-${kind}-${++seq}`,owner:actor,scope:input.scope,name:nameOf(input.name),kind:input.kind};
    if(kind==='account') item.balance=old?old.balance:money(input.balance);
    else { item.reserved_amount=old?old.reserved_amount:money(input.reserved_amount); if(input.target_amount!==undefined) item.target_amount=money(input.target_amount); }
    if(old) Object.assign(old,item); else rows.push(item);
    return clone(item);
  }
  return {
    view(actor,scope,month,today,windowDays) {
      validActor(actor); validScope(scope);
      const aa=accounts.filter(a=>visible(actor,scope,a));
      const ff=funds.filter(f=>visible(actor,scope,f));
      const bb=bills.filter(b=>visible(actor,scope,b));
      const tt=transactions.filter(t=>t.month===month&&(scope==='shared'?t.visibility==='shared':t.owner===actor&&t.scope==='personal'));
      // Do not expose private account IDs in shared view of personal transactions.
      const safe=tt.map(t=>{ const row={...t}; if(t.owner!==actor && t.scope==='personal') delete row.account_id; return row; });
      return clone({accounts:aa,funds:ff,bills:bb,transactions:safe,summary:summarize(tt),totals:spendable(aa,bb,today,windowDays)});
    },
    saveTransaction(actor,input,categories,id) {
      const t=validateTx(actor,input,categories);
      const old=id?transactions.find(x=>x.id===id):null;
      if(id) requireValue(old&&!old.fixture&&old.owner===actor,'Chỉ sửa giao dịch mới do mình tạo');
      applyChanges([...(old?[[findAccount(old.account_id),-delta(old)]]:[]),[findAccount(t.account_id),delta(t)]]);
      if(old) { Object.assign(old,t); return clone(old); }
      const saved={...t,id:`r02-t-${++seq}`}; transactions.push(saved); return clone(saved);
    },
    deleteTransaction(actor,id) {
      validActor(actor); const i=transactions.findIndex(t=>t.id===id); const t=transactions[i];
      requireValue(t&&!t.fixture&&t.owner===actor,'Chỉ xóa giao dịch mới do mình tạo');
      applyChanges([[findAccount(t.account_id),-delta(t)]]); transactions.splice(i,1);
    },
    saveAccount(actor,input,id) { return saveItem(actor,input,id,'account'); },
    saveFund(actor,input,id) { return saveItem(actor,input,id,'fund'); }
  };
}
