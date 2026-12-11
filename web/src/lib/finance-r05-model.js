// Trusted pilot: retain R04 pure transition and add Cloud-specific authorization/undo.
import {transition, bucketKey, available, FUNDS} from './finance-ledger.js';
import {
    activeFundCatalog,
    isArchivedFund
} from './finance-ledger.js';
const fail=(v,m)=>{if(!v)throw Error(m);};
const idOK=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(v)&&!['__proto__','constructor','prototype'].includes(v);
const dateOK=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const amountOK=v=>Number.isSafeInteger(v)&&v>0;
const kinds=new Set([
            'rename_fund',
            'archive_fund',
            'restore_fund',
            'delete_fund','plan_batch','copy_plans','create_fund','join','custody','account','income','expense','transfer','plan','contribute','receive_contribution','shared_expense','shared_advance','partner_advance','old_debt','approve','send_refund','receive_refund','rollover','reverse','opening_shared','reverse_shared','reverse_contribution']);
const keys=new Set(['plans','id','type','date','amount','note','name','kind','account','to','category','share','period','fund','toPeriod','direction','claim']);
export function validateCommand(cmd,categories,today){
 fail(cmd&&typeof cmd==='object'&&!Array.isArray(cmd),'Lệnh không hợp lệ');
 fail(Object.keys(cmd).every(k=>keys.has(k)),'Trường lệnh không hợp lệ');
 fail(idOK(cmd.id)&&kinds.has(cmd.type)&&dateOK(cmd.date)&&cmd.date<=today,'ID, ngày hoặc nghiệp vụ không hợp lệ');
 for(const [k,v] of Object.entries(cmd)){
  if(k==='plans')fail(
            cmd.type==='plan_batch'&&
            Array.isArray(v)&&
            v.length>0&&v.length<=100&&
            v.every(x=>
                x&&typeof x==='object'&&
                !Array.isArray(x)&&
                Object.keys(x).length===3&&
                idOK(x.fund)&&
                Number.isSafeInteger(x.amount)&&
                x.amount>=0&&
                typeof x.note==='string'&&
                x.note.length<=500
            )&&
            new Set(v.map(x=>x.fund)).size===v.length,
            'Kế hoạch không hợp lệ'
        );
        else if(k==='amount') fail(Number.isSafeInteger(v)&&v>=0,'Số tiền không hợp lệ');
  else if(k==='share')fail(typeof v==='boolean','Quyền chia sẻ không hợp lệ');
  else fail(typeof v==='string'&&v.length<=500,'Trường văn bản không hợp lệ');
 }
 for(const k of ['account','to','claim'])if(cmd[k])fail(idOK(cmd[k]),'ID tham chiếu không hợp lệ');
 if(['income','expense','partner_advance'].includes(cmd.type))fail(categories[cmd.type==='income'?'income':'expense'].some(c=>c.id===cmd.category),'Danh mục không hợp lệ');
 if(cmd.type==='old_debt')fail(['owe','lent'].includes(cmd.direction),'Hướng công nợ không hợp lệ');
 if(['plan_batch','copy_plans'].includes(cmd.type))
            fail(
                /^\d{4}-(0[1-9]|1[0-2])$/.test(cmd.period)&&
                cmd.id.length<=90,
                'Kỳ hoặc ID không hợp lệ'
            );

        if(cmd.type==='plan_batch')
            fail(
                Array.isArray(cmd.plans)&&cmd.plans.length>0,
                'Thiếu kế hoạch'
            );

        if(cmd.type==='create_fund'&&cmd.amount!==undefined)
            fail(
                /^\d{4}-(0[1-9]|1[0-2])$/.test(cmd.period)&&
                cmd.id.length<=90,
                'Kỳ hoặc ID không hợp lệ'
            );

        return cmd;
}
export function transitionR05(p0,s0,actor,cmd,{members,custodian,categories,today,maxStateBytes=450000}){
 validateCommand(cmd,categories,today);
 fail(members.length===2&&new Set(members).size===2&&members.includes(actor)&&members.includes(custodian),'Không được cấp quyền');
 fail(p0.owner===actor&&s0.members.every(x=>members.includes(x))&&new Set(s0.members).size===s0.members.length&&(!s0.custodian||s0.custodian===custodian),'Cấu hình hai thành viên không khớp');
 if(cmd.type==='custody')fail(actor===custodian,'Chỉ người giữ tiền đã cấu hình được liên kết ngân hàng');
 if(cmd.type==='send_refund'){
   const c=s0.claims[cmd.claim];if(c?.kind==='shared'&&c.creditor===actor)fail(cmd.account===p0.custody,'Hoàn nội bộ phải vào chính ngân hàng giữ tiền chung');
 }
 let next;

        if(
            ['plan_batch','copy_plans'].includes(cmd.type)||
            (
                cmd.type==='create_fund'&&
                cmd.amount!==undefined
            )
        ){
            fail(
                s0.members.includes(actor),
                'Hãy tham gia không gian chung'
            );

            fail(
                !p0.events.some(e=>e.id===cmd.id)&&
                !s0.events.some(e=>e.id===cmd.id),
                'Lệnh đã ghi'
            );

            next={
                privateState:p0,
                sharedState:s0
            };

            let plans;
            let target=cmd.period;

            if(cmd.type==='create_fund'){

                next=transition(p0,s0,actor,cmd);

                plans=[{
                    fund:'custom_'+cmd.id,
                    amount:cmd.amount,
                    note:cmd.note??''
                }];

            }else if(cmd.type==='copy_plans'){

                const [y,m]=cmd.period.split('-').map(Number);

                const expected=
                    (m===12?y+1:y)+'-'+
                    String(m===12?1:m+1).padStart(2,'0');

                fail(
                    cmd.toPeriod===expected,
                    'Chỉ sao chép sang tháng kế tiếp'
                );

                target=expected;

                plans=Object.values(s0.buckets)
                    .filter(v=>
                        v.period===cmd.period&&
                        Object.hasOwn(
                            activeFundCatalog(s0),
                            v.fund
                        )&&
                        !v.provisional&&(
            !s0.buckets[target+'_'+v.fund]||
            s0.buckets[target+'_'+v.fund].provisional===true
        )
                    )
                    .map(v=>({
                        fund:v.fund,
                        amount:v.target,
                        note:v.note??''
                    }));

            }else{
                plans=cmd.plans;
            }

            for(const [i,v] of plans.entries()){

                next=transition(
                    next.privateState,
                    next.sharedState,
                    actor,
                    {
                        id:cmd.id+'_p'+i,
                        type:'plan',
                        date:cmd.date,
                        period:target,
                        fund:v.fund,
                        amount:v.amount,
                        note:v.note
                    }
                );
            }

        }else if(!['opening_shared','reverse_shared','reverse_contribution'].includes(cmd.type))next=transition(p0,s0,actor,cmd);
 else{
  const p=structuredClone(p0),s=structuredClone(s0);
  fail(s.members.includes(actor),'Hãy tham gia không gian chung');
  fail(!p.events.some(e=>e.id===cmd.id)&&!s.events.some(e=>e.id===cmd.id),'Lệnh đã ghi');
  const journal=(type,amount,extra)=>s.events.push({id:cmd.id,date:cmd.date,type,amount,actor,...extra});
  const log=(type,amount,extra)=>p.events.push({id:cmd.id,date:cmd.date,type,amount,note:String(cmd.note??''),...extra});
  const restore=(account,n)=>{const a=p.accounts[account];fail(a&&Number.isSafeInteger(a.balance+n)&&a.balance+n>=0,'Số dư không hợp lệ');a.balance+=n;};
  if(cmd.type==='opening_shared'){

            fail(
                !isArchivedFund(s,cmd.fund),
                'Khôi phục quỹ trước khi nhập số dư'
            );
   fail(actor===custodian&&s.custodian===actor&&p.custody,'Chỉ người giữ tiền đã liên kết ví');
   const b=bucketKey(cmd.period,cmd.fund,s),v=s.buckets[b];
   fail(v&&amountOK(cmd.amount),'Lập kế hoạch quỹ trước, số tiền phải dương');
   fail(v.cash===0&&v.carry===0&&Object.keys(v.paid).length===0&&!s.events.some(e=>e.bucket===b&&e.type!=='plan')&&!Object.values(s.claims).some(c=>c.bucket===b),'Chỉ nhập số dư chung đầu kỳ cho quỹ chưa hoạt động');
   v.cash=cmd.amount;v.carry=cmd.amount;journal('opening_shared',cmd.amount,{bucket:b,note:String(cmd.note??'')});
  }else if(cmd.type==='reverse_shared'){
   const e=s.events.find(e=>e.id===cmd.claim&&e.type==='shared_expense');
   fail(e&&e.actor===actor&&!e.reversed&&amountOK(e.amount),'Chỉ đảo chi chung do bạn ghi, chưa đảo');
   const v=s.buckets[e.bucket];fail(v,'Quỹ không tồn tại');
   if(e.claim){const c=s.claims[e.claim],original=p.events.find(x=>x.id===e.claim&&x.type==='advance');fail(c?.status==='approved'&&c.creditor===actor&&original,'Không thể đảo khoản đã gửi hoàn / đã nhận');restore(original.account,e.amount);c.status='cancelled';log('reverse_advance',e.amount,{account:original.account,ref:e.id});}
   else{fail(actor===custodian&&s.custodian===actor,'Chỉ người giữ tiền được đảo chi trực tiếp');fail(Number.isSafeInteger(v.cash+e.amount),'Số dư không hợp lệ');v.cash+=e.amount;}
   e.reversed=true;journal('reverse_shared',e.amount,{bucket:e.bucket,ref:e.id});
  }else{
   const c=s.contributions[cmd.claim],e=p.events.find(x=>x.id===cmd.claim&&x.type==='contribution');
   fail(c&&c.status==='sent'&&c.sender===actor&&e,'Chỉ hủy khoản góp của bạn chưa xác nhận nhận');
   restore(e.account,c.amount);c.status='cancelled';log('reverse_contribution',-c.amount,{account:e.account,bucket:c.bucket,ref:cmd.claim,date:e.date});journal('reverse_contribution',c.amount,{bucket:c.bucket,ref:cmd.claim});
   // Personal contribution summary R04 sums contribution events; use a negative adjustment.
   p.events.at(-1).type='contribution';
  }
  next={privateState:p,sharedState:s};
 }
 for(const v of Object.values(next.privateState.accounts))fail(Number.isSafeInteger(v.balance)&&v.balance>=0,'Ví âm');
 for(const b of Object.keys(next.sharedState.buckets))fail(Number.isSafeInteger(available(next.sharedState,b))&&available(next.sharedState,b)>=0,'Quỹ âm');
 // Conservative stop before the Firestore 1 MiB document limit. Not an archive implementation.
 for(const state of [next.privateState,next.sharedState])fail(new TextEncoder().encode(JSON.stringify(state)).length<=maxStateBytes,'Sổ pilot gần giới hạn dung lượng; dừng ghi và xuất/migrate trước khi tiếp tục');
 return next;
}
