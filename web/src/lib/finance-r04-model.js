// R04 rehearsal ledger. Money is integer VND. Pure transition; no I/O.
export const FUNDS={home:'Trọ và hóa đơn',food:'Ăn uống, đi chợ',date:'Dating',household:'Đồ dùng gia đình',health:'Y tế và khẩn cấp'};
export const emptyPrivate=uid=>({owner:uid,accounts:{},events:[],custody:''});
export const emptyShared=()=>({custodian:'',members:[],buckets:{},contributions:{},claims:{},events:[]});
const ok=(v,m)=>{if(!v)throw new Error(m);};
const integer=(v,min=0)=>{ok(Number.isSafeInteger(v)&&v>=min,'Số tiền không hợp lệ hoặc không đủ số dư');return v;};
const text=(v,max=120)=>{v=String(v??'').trim();ok(v.length>0&&v.length<=max,'Thông tin không hợp lệ');return v;};
const key=(v)=>{ok(typeof v==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(v)&&!['__proto__','constructor','prototype'].includes(v),'ID không hợp lệ');return v;};
const period=v=>{ok(typeof v==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(v),'Kỳ không hợp lệ');return v;};
const date=v=>{ok(typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v,'Ngày không hợp lệ');return v;};
export function bucketKey(month,fund){period(month);ok(Object.hasOwn(FUNDS,fund),'Quỹ không hợp lệ');return `${month}_${fund}`;}
export function outstanding(s,b){return Object.values(s.claims).filter(c=>c.kind==='shared'&&c.bucket===b&&c.status==='approved').reduce((a,c)=>a+c.amount,0);}
export function available(s,b){return (s.buckets[b]?.cash??0)-outstanding(s,b);}
export function sharedTotals(s){const cash=Object.values(s.buckets).reduce((n,b)=>n+b.cash,0),owed=Object.keys(s.buckets).reduce((n,b)=>n+outstanding(s,b),0);return {cash,owed,available:cash-owed};}
export function personalTotals(p,s,month){const ev=p.events.filter(e=>e.date.slice(0,7)===month);const sum=t=>ev.filter(e=>e.type===t).reduce((n,e)=>n+e.amount,0);const claims=Object.values(s.claims);return {cash:Object.values(p.accounts).reduce((n,a)=>n+a.balance,0),income:sum('income'),expense:sum('expense'),contributed:sum('contribution'),receivable:claims.filter(c=>c.creditor===p.owner&&['approved','sent'].includes(c.status)).reduce((n,c)=>n+c.amount,0),payable:claims.filter(c=>c.kind!=='shared'&&c.debtor===p.owner&&c.status==='approved').reduce((n,c)=>n+c.amount,0)};}
export function transition(privateBefore,sharedBefore,actor,cmd){
 const p=structuredClone(privateBefore??emptyPrivate(actor)),s=structuredClone(sharedBefore??emptyShared());key(actor);ok(p.owner===actor,'Sai chủ sở hữu');const id=key(cmd.id),day=date(cmd.date);ok(!p.events.some(e=>e.id===id)&&!s.events.some(e=>e.id===id),'Thao tác đã được ghi');
 const amount=()=>integer(cmd.amount,1);const note=String(cmd.note??'').trim();ok(note.length<=500,'Ghi chú quá dài');
 const log=(type,n,extra={})=>p.events.push({id,date:day,type,amount:n,note,...extra});
 const journal=(type,n,extra={})=>s.events.push({id,date:day,type,amount:n,actor,...extra});
 const account=a=>{key(a);ok(Object.hasOwn(p.accounts,a),'Không tìm thấy ví cá nhân');return p.accounts[a];};
 const move=(a,n)=>{const v=account(a);v.balance=integer(v.balance+n);};
 const member=()=>ok(s.members.includes(actor),'Hãy tham gia không gian chung trước');
 const custodian=()=>{member();ok(s.custodian===actor&&p.custody&&account(p.custody).kind==='bank','Chỉ người giữ tiền đã liên kết ngân hàng được thực hiện');};
 const other=()=>{member();const uid=s.members.find(x=>x!==actor);ok(uid,'Cần đủ hai thành viên');return uid;};
 const bucket=()=>{member();const b=bucketKey(cmd.period,cmd.fund);ok(Object.hasOwn(s.buckets,b),'Lập kế hoạch quỹ trước');return b;};
 const claim=()=>{member();key(cmd.claim);ok(Object.hasOwn(s.claims,cmd.claim),'Không tìm thấy công nợ');return s.claims[cmd.claim];};
 switch(cmd.type){
 case 'join':ok(!s.members.includes(actor)&&s.members.length<2,'Đã tham gia hoặc đủ hai thành viên');s.members.push(actor);journal('join',0);break;
 case 'custody':member();ok(!s.custodian||s.custodian===actor,'Đã có người giữ tiền');ok(account(cmd.account).kind==='bank','Chọn tài khoản ngân hàng');ok(!p.custody||p.custody===cmd.account,'Chưa hỗ trợ đổi tài khoản giữ hộ');p.custody=cmd.account;s.custodian=actor;journal('custody',0);break;
 case 'account':ok(!Object.hasOwn(p.accounts,id),'Ví đã tồn tại');ok(['cash','bank','ewallet'].includes(cmd.kind),'Loại ví sai');p.accounts[id]={name:text(cmd.name),kind:cmd.kind,opening:integer(cmd.amount),balance:cmd.amount};log('opening',cmd.amount,{account:id});break;
 case 'income':case 'expense':{const n=amount();const category=text(cmd.category);move(cmd.account,cmd.type==='income'?n:-n);log(cmd.type,n,{account:cmd.account,category});if(cmd.share===true){member();journal('personal_share',n,{entryType:cmd.type,category,note});}break;}
 case 'transfer':{const n=amount();ok(cmd.account!==cmd.to,'Hai ví phải khác nhau');move(cmd.account,-n);move(cmd.to,n);log('transfer',n,{account:cmd.account,to:cmd.to});break;}
 case 'plan':{member();const b=bucketKey(cmd.period,cmd.fund);const target=integer(cmd.amount);const prev=s.buckets[b];s.buckets[b]={period:cmd.period,fund:cmd.fund,target,cash:prev?.cash??0,paid:prev?.paid??{},carry:prev?.carry??0};journal('plan',target,{bucket:b});break;}
 case 'contribute':{const b=bucket(),n=amount();ok(s.custodian,'Chưa chọn người giữ tiền');move(cmd.account,-n);log('contribution',n,{account:cmd.account,bucket:b});if(actor===s.custodian){custodian();ok(cmd.account===p.custody,'Chuyển tiền về ngân hàng giữ hộ trước');s.buckets[b].cash=integer(s.buckets[b].cash+n);s.buckets[b].paid[actor]=integer((s.buckets[b].paid[actor]??0)+n);}else{s.contributions[id]={sender:actor,bucket:b,amount:n,date:day,status:'sent'};}journal('contribution',n,{bucket:b,status:actor===s.custodian?'received':'sent'});break;}
 case 'receive_contribution':{custodian();key(cmd.claim);const c=s.contributions[cmd.claim];ok(c&&c.status==='sent','Khoản góp không chờ nhận');c.status='received';const b=s.buckets[c.bucket];b.cash=integer(b.cash+c.amount);b.paid[c.sender]=integer((b.paid[c.sender]??0)+c.amount);journal('receive_contribution',c.amount,{bucket:c.bucket,ref:cmd.claim});break;}
 case 'shared_expense':{custodian();const b=bucket(),n=amount();ok(available(s,b)>=n,'Quỹ không đủ tiền khả dụng');s.buckets[b].cash-=n;journal('shared_expense',n,{bucket:b,note});break;}
 case 'shared_advance':{const b=bucket(),n=amount();ok(available(s,b)>=n,'Quỹ không đủ tiền khả dụng');move(cmd.account,-n);log('advance',n,{account:cmd.account,bucket:b});s.claims[id]={kind:'shared',creditor:actor,debtor:'shared',bucket:b,amount:n,date:day,note,status:'approved'};journal('shared_expense',n,{bucket:b,note,claim:id});break;}
 case 'partner_advance':{const debtor=other(),n=amount();move(cmd.account,-n);log('advance',n,{account:cmd.account});s.claims[id]={kind:'personal',creditor:actor,debtor,amount:n,date:day,note,category:text(cmd.category),status:'pending'};journal('partner_advance',n,{claim:id});break;}
 case 'old_debt':{const uid=other(),n=amount();s.claims[id]={kind:'debt',creditor:cmd.direction==='owe'?uid:actor,debtor:cmd.direction==='owe'?actor:uid,amount:n,date:day,note,status:'pending',proposedBy:actor};journal('old_debt',n,{claim:id});break;}
 case 'approve':{const c=claim();ok(c.status==='pending'&&((c.kind==='personal'&&c.debtor===actor)||(c.kind==='debt'&&c.proposedBy!==actor)),'Không có quyền xác nhận');c.status='approved';if(c.kind==='personal')p.events.push({id,date:c.date,type:'expense',amount:c.amount,note:c.note,category:c.category,claim:cmd.claim});journal('approve',c.amount,{claim:cmd.claim});break;}
 case 'send_refund':{const c=claim();ok(c.status==='approved','Khoản không chờ hoàn');if(c.kind==='shared'){custodian();const b=s.buckets[c.bucket];b.cash=integer(b.cash-c.amount);}else{ok(c.debtor===actor,'Chỉ người cần trả được hoàn');move(cmd.account,-c.amount);log('refund_sent',c.amount,{account:cmd.account,claim:cmd.claim});}if(c.creditor===actor){move(cmd.account,c.amount);log('refund_received',c.amount,{account:cmd.account,claim:cmd.claim});c.status='settled';}else c.status='sent';journal('send_refund',c.amount,{claim:cmd.claim});break;}
 case 'receive_refund':{const c=claim();ok(c.status==='sent'&&c.creditor===actor,'Khoản không chờ bạn xác nhận');move(cmd.account,c.amount);log('refund_received',c.amount,{account:cmd.account,claim:cmd.claim});c.status='settled';journal('receive_refund',c.amount,{claim:cmd.claim});break;}
 case 'rollover':{member();const b=bucket(),dest=bucketKey(cmd.toPeriod,cmd.fund);ok(dest!==b&&cmd.toPeriod>cmd.period&&Object.hasOwn(s.buckets,dest),'Chọn kỳ sau đã lập kế hoạch');const n=amount();ok(n<=available(s,b),'Không đủ số dư chưa cam kết');s.buckets[b].cash-=n;s.buckets[dest].cash=integer(s.buckets[dest].cash+n);s.buckets[dest].carry=integer(s.buckets[dest].carry+n);journal('rollover',n,{bucket:b,to:dest});break;}
 case 'reverse':{key(cmd.claim);const e=p.events.find(e=>e.id===cmd.claim);ok(e&&['income','expense'].includes(e.type)&&e.amount>0&&e.account&&!e.reversal&&!p.events.some(x=>x.reversal===e.id),'Chỉ đảo giao dịch cá nhân trực tiếp chưa đảo');move(e.account,e.type==='income'?-e.amount:e.amount);log(e.type,-e.amount,{account:e.account,category:e.category,reversal:e.id,date:e.date,recorded_date:day});const shared=s.events.find(x=>x.id===e.id&&x.type==='personal_share');if(shared){shared.reversed=true;journal('reverse_share',e.amount,{ref:e.id});}break;}
 default:throw new Error('Nghiệp vụ không hợp lệ');}
 for(const b of Object.keys(s.buckets))ok(available(s,b)>=0,'Quỹ âm');return {privateState:p,sharedState:s};
}
