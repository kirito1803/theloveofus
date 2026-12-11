import {renderBudget,mountBudget} from './finance-budget.js';

// Finance R05 UI — per-fund actions, period-aware forms, and nested contribution rows.
// Compatible with R05 gateway and R04 ledger model; no changes to database or rules.
import {esc} from '../lib/html.js';
import {formatVND as money} from '../lib/money.js';
import {todayISO} from '../lib/date.js';
import {fundCatalog,activeFundCatalog,fundingDetails,available,outstanding,sharedTotals,personalTotals} from '../lib/finance-ledger.js';

const opt=(v,l,selected=false)=>`<option value="${esc(v)}"${selected?' selected':''}>${esc(l)}</option>`;

const row=(name,sub,value,action='')=>`
 <div class="fin-row">
  <div>${esc(name)}<small>${esc(sub)}</small></div>
  <div class="live-end">
   <strong>${esc(value)}</strong>${action}
  </div>
 </div>`;

const panel=(name,body)=>`
 <section class="fin-panel">
  <h2>${esc(name)}</h2>
  ${body||'<p class="fin-empty">Chưa có dữ liệu</p>'}
 </section>`;

const button=(name,op,claim='',fund='',period='')=>`
 <button class="live-btn"
  type="button"
  data-op="${esc(op)}"
  data-claim="${esc(claim)}"
  data-fund="${esc(fund)}"
  data-period="${esc(period)}">
  ${esc(name)}
 </button>`;

const labels={
 join:'Tham gia không gian chung',
 custody:'Liên kết ngân hàng giữ tiền chung',
 account:'Tạo ví thực tế',
 income:'Nhận thu nhập',
 expense:'Chi cá nhân',
 transfer:'Chuyển giữa ví của tôi',
 plan:'Lập / sửa kế hoạch quỹ',
 contribute:'Góp quỹ',
 receive_contribution:'Xác nhận đã nhận tiền góp',
 shared_expense:'Chi trực tiếp từ tiền chung',
 shared_advance:'Ứng tiền cho cả hai',
 partner_advance:'Mua hộ người yêu',
 old_debt:'Ghi nợ gốc cũ',
 approve:'Xác nhận công nợ',
 send_refund:'Đã chuyển hoàn tiền',
 receive_refund:'Đã nhận hoàn tiền',
 rollover:'Chuyển quỹ dư sang kỳ sau',
 reverse:'Đảo giao dịch cá nhân',
 opening_shared:'Nhập tiền chung đầu kỳ',
 reverse_shared:'Đảo chi chung',
 reverse_contribution:'Hủy góp chưa nhận'
};

const names={
 opening:'Số dư đầu kỳ',
 income:'Thu nhập',
 expense:'Chi cá nhân',
 transfer:'Chuyển ví',
 contribution:'Góp quỹ',
 advance:'Ứng hộ',
 refund_sent:'Hoàn tiền đi',
 refund_received:'Nhận hoàn tiền',
 shared_expense:'Chi chung',
 receive_contribution:'Nhận tiền góp',
 personal_share:'Chia sẻ chi/thu cá nhân',
 reverse_share:'Đảo khoản chia sẻ',
 partner_advance:'Mua hộ',
 old_debt:'Nợ cũ',
 approve:'Xác nhận',
 send_refund:'Đã chuyển hoàn',
 receive_refund:'Đã nhận hoàn',
 rollover:'Chuyển kỳ',
 join:'Tham gia',
 custody:'Giữ tiền',
 plan:'Kế hoạch',
 opening_shared:'Tiền chung đầu kỳ',
 reverse_shared:'Đảo chi chung',
 reverse_advance:'Đảo ứng hộ',
 reverse_contribution:'Hủy góp'
};

const status={
 pending:'Chờ xác nhận',
 approved:'Chờ hoàn',
 sent:'Đã chuyển · chờ nhận',
 settled:'Đã hoàn đủ',
 received:'Đã nhận',
 cancelled:'Đã hủy'
};

const bucketOps=new Set([
 'plan',
 'contribute',
 'shared_expense',
 'shared_advance',
 'rollover',
 'opening_shared'
]);

const sum=xs=>xs.reduce((n,v)=>n+v,0);

export async function render({el,config,data}){

 let state=await data.snapshot(),
     tab='personal',
     op='',
     selected='',
     selectedFund='',
     selectedPeriod='',
     busy=false,
     msg='';

 const today=todayISO(config.userDefaults.timezone);
 let month=today.slice(0,7);

 const tabs={
  personal:'Của tôi',
  shared:'Của hai đứa',
  budget:'Kế hoạch',
  claims:'Hoàn tiền',
  report:'Thống kê'
 };
 const viewKey =
    'theloveofus.finance.view.'
    + data.environment
    + '.'
    + data.uid;

 try {
    const v = JSON.parse(
        sessionStorage.getItem(viewKey) || 'null'
    );

    if (v && Object.hasOwn(tabs, v.tab)) {
        tab = v.tab;
    }

    if (
        v
        && /^\d{4}-(0[1-9]|1[0-2])$/.test(v.month)
    ) {
        month = v.month;
    }
 } catch {}


 const who=uid=>
  uid===data.uid
   ?'Bạn'
   :uid==='shared'
    ?'Quỹ chung'
    :'Người còn lại';

 const clearForm=()=>{
  op='';
  selected='';
  selectedFund='';
  selectedPeriod='';
 };

 /* =====================================================
    FUND OPTIONS
    ===================================================== */

 const fundOptions=(s,period,choice,kind)=>{
  const entries=Object.entries(activeFundCatalog(s)).filter(
                ([f])=>kind==='plan'||
                    (
                        s.buckets[period+'_'+f]&&
                        !s.buckets[period+'_'+f].provisional
                    )
  );

  return entries.length
   ?entries.map(([f,n])=>opt(f,n,f===choice)).join('')
   :opt('','Chưa có kế hoạch quỹ trong kỳ này',true);
 };

 /* =====================================================
    FUND RENDERER
    ===================================================== */

 const expandedBudget=new Set();

        function fundRows(s,member,holder){

            if(tab==='budget')return renderBudget({
                s,member,holder,month,
                uid:data.uid,
                expanded:expandedBudget,
                esc,money,fundCatalog,
                available,outstanding,button,sum
            });

  return Object.entries(fundCatalog(state.sharedState)).map(([f,name])=>{

   const k=month+'_'+f;
   const b=s.buckets[k];

   const plan=member&&tab==='budget'
    ?button(
      b?'Sửa kế hoạch':'Lập kế hoạch',
      'plan','',f,month
     )
    :'';

   if(!b){
    return row(name,'Chưa lập kế hoạch','—',plan);
   }

   if(b.provisional){

                return row(
                    name,
                    'Đã nhận tiền từ kỳ trước. Chưa lập kế hoạch.',
                    money(available(s,k))
                );
            }

            const paid=sum(Object.values(b.paid));
   const funding=fundingDetails(s,k);
            const planned=funding.remaining??0;
   const mine=b.paid[data.uid]??0;

   const sent=Object.values(s.contributions).filter(
    c=>c.bucket===k&&c.status==='sent'
   );

   const mySent=sum(
    sent.filter(c=>c.sender===data.uid)
        .map(c=>c.amount)
   );

   const otherSent=sum(
    sent.filter(c=>c.sender!==data.uid)
        .map(c=>c.amount)
   );

   const low=Math.floor(planned/2);
   const high=Math.ceil(planned/2);

   const split=low===high
    ?money(low)
    :money(low)+' – '+money(high);

   let actions=plan;

   if(
                member&&s.custodian&&
                !b.provisional&&
                Object.hasOwn(activeFundCatalog(s),f)
            ){

    if(tab==='budget'){

     actions+=button(
      'Góp quỹ','contribute','',f,month
     );

     if(available(s,k)>0){
      actions+=button(
       'Chuyển kỳ','rollover','',f,month
      );
     }

     if(
      holder
      &&b.cash===0
      &&b.carry===0
      &&Object.keys(b.paid).length===0
      &&!s.events.some(
       e=>e.bucket===k&&e.type!=='plan'
      )
      &&!Object.values(s.claims).some(
       c=>c.bucket===k
      )
     ){
      actions+=button(
       'Nhập đầu kỳ','opening_shared','',f,month
      );
     }

    }else if(tab==='shared'){

     actions+=button(
      'Ứng hộ','shared_advance','',f,month
     );

     if(holder){
      actions+=button(
       'Chi chung','shared_expense','',f,month
      );
     }
    }
   }

   return `
    <div class="fin-fund-item"
     style="
      border-top:1px solid var(--border-subtle);
      padding:12px 0
     ">

     <div class="fin-row"
      style="border-top:0;padding:0 0 8px">

      <div>
       <strong>${esc(name)}</strong>
       <small>
        ${esc(
         'Kế hoạch '+money(b.target)
         +' · Đã góp '+money(paid)
         +' · Dư chuyển kỳ '+money(b.carry)
         +' · Còn cần góp '
         +money((funding.remaining??0))
         +' · Chờ hoàn '+money(outstanding(s,k))
        )}
       </small>
      </div>

      <strong>${esc(money(available(s,k)))}</strong>

     </div>

     <div style="
      margin-left:16px;
      padding-left:16px;
      border-left:2px solid var(--border-default)
     ">

      ${row(
       'Mỗi người dự kiến',
       'Chia đều theo mục tiêu sau phần dư chuyển kỳ',
       split
      )}

      ${row(
       'Bạn đã góp',
       mySent?'Đang chờ nhận '+money(mySent):'',
       money(mine)
      )}

      ${row(
       'Người còn lại đã góp',
       otherSent?'Đang chờ nhận '+money(otherSent):'',
       money(paid-mine)
      )}

      ${actions?`
       <div class="live-end"
        style="
         padding-top:8px;
         justify-content:flex-start
        ">
        ${actions}
       </div>
      `:''}

     </div>
    </div>`;
  }).join('');
 }

 /* =====================================================
    PAGE RENDERER
    ===================================================== */

 function draw(){
            if(tab!=='report')
                month=today.slice(0,7);

        try {
            sessionStorage.setItem(
                viewKey,
                JSON.stringify({tab, month})
            );
        } catch {}

    

  const {privateState:p,sharedState:s}=state;

  const a=personalTotals(p,s,month);
  const g=sharedTotals(s);

  const member=s.members.includes(data.uid);
  const holder=s.custodian===data.uid;

  const actions=(
   tab==='personal'
    ?['account','income','expense','transfer']
    :tab==='shared'
     ?['shared_advance',...(holder?['shared_expense']:[])]
     :tab==='budget'
      ?['plan']
      :tab==='claims'
       ?['partner_advance','old_debt']
       :[]
  ).filter(
   x=>![
    'shared_advance',
    'shared_expense',
    'plan',
    'partner_advance',
    'old_debt'
   ].includes(x)||member
  );

  let content='';

  /* PERSONAL */

  if(tab==='personal'){

   content=`
    <div class="fin-top">

     <section class="fin-hero">
      <p>Tiền cá nhân thực tế</p>

      <div class="fin-value">${money(a.cash)}</div>

      <small>
       Không tính tiền chung giữ hộ và khoản đang ứng
      </small>

      ${row('Cần được hoàn','',money(a.receivable))}

      ${row(
       'Cần hoàn cho người khác','',
       money(a.payable)
      )}

      ${row(
       'Đã góp kỳ đang xem',
       'Không tính là chi phí',
       money(a.contributed)
      )}
     </section>

     <div class="fin-stats">
      ${panel('Thu tháng',money(a.income))}
      ${panel('Chi cá nhân tháng',money(a.expense))}
     </div>

    </div>`;

   content+=panel(
    'Ví thực tế',
    Object.entries(p.accounts).map(([id,v])=>
     row(
      v.name,
      id===p.custody
       ?'Phần cá nhân · số dư ngân hàng dự kiến = '
        +money(v.balance+g.cash)
       :v.kind,
      money(v.balance)
     )
    ).join('')
   );

   content+=panel(
    'Nhật ký cá nhân',
    p.events
     .filter(e=>e.date.startsWith(month))
     .slice()
     .reverse()
     .map(e=>row(
      e.note||names[e.type]||e.type,
      e.date+' · '+(names[e.type]||e.type)
       +(e.reversal?' · Điều chỉnh':''),
      money(e.amount),

      ['income','expense'].includes(e.type)
       &&e.account
       &&!e.reversal
       &&!p.events.some(x=>x.reversal===e.id)

       ?button('Đảo','reverse',e.id)
       :''
     )).join('')
   );

  /* SHARED / BUDGET */

  }else if(tab==='shared'||tab==='budget'){

   if(tab==='shared'){

    content=`
     <section class="fin-hero">

      <p>Tiền chung còn sử dụng được · tất cả kỳ</p>

      <div class="fin-value">
       ${money(g.available)}
      </div>

      ${row(
       'Tiền chung đang giữ',
       'Đã nhận thực tế',
       money(g.cash)
      )}

      ${row(
       'Chờ hoàn đã ứng',
       'Đã giữ lại trong ngân sách',
       money(g.owed)
      )}

      ${row(
       'Tiền góp đang chuyển',
       'Chưa tính vào tiền giữ',
       money(sum(
        Object.values(s.contributions)
         .filter(c=>c.status==='sent')
         .map(c=>c.amount)
       ))
      )}

      ${row(
       'Người giữ tiền','',
       s.custodian?who(s.custodian):'Chưa chọn'
      )}

     </section>`;
   }

   if(tab==='budget'&&!s.custodian){
    content+=`
     <p class="fin-note">
      Có thể lập kế hoạch ngay; để góp tiền,
      người giữ tiền cần liên kết ngân hàng trước.
     </p>`;
   }

   content+=panel(
    'Quỹ kỳ '+month,
    fundRows(s,member,holder)
   );

   content+=panel(
    'Góp tiền đang chờ xác nhận',

    Object.entries(s.contributions)
     .filter(([,c])=>c.status==='sent')
     .map(([id,c])=>row(
      who(c.sender)+' · '+c.bucket,
      c.date,
      money(c.amount),

      holder
       ?button('Đã nhận','receive_contribution',id)
       :c.sender===data.uid
        ?button('Hủy ghi nhầm','reverse_contribution',id)
        :''
     )).join('')
   );

   if(tab==='shared'){

    content+=panel(
     'Nhật ký chi chung',

     s.events
      .filter(
       e=>e.type==='shared_expense'
        &&e.date.startsWith(month)
      )
      .slice()
      .reverse()
      .map(e=>row(
       e.note||'Chi chung',
       e.date+' · '+e.bucket
        +(e.reversed?' · Đã đảo':''),
       money(e.amount),

       e.actor===data.uid
        &&!e.reversed
        &&(!e.claim||s.claims[e.claim]?.status==='approved')

        ?button('Đảo','reverse_shared',e.id)
        :''
      )).join('')
    );
   }

  /* CLAIMS */

  }else if(tab==='claims'){

   content=panel(
    'Chờ hoàn / xác nhận',

    Object.entries(s.claims)
     .filter(
      ([,c])=>!['settled','cancelled'].includes(c.status)
     )
     .map(([id,c])=>{

      let act='';

      if(
       c.status==='pending'
       &&(
        (c.kind==='personal'&&c.debtor===data.uid)
        ||(c.kind==='debt'&&c.proposedBy!==data.uid)
       )
      ){
       act=button('Xác nhận','approve',id);
      }

      if(
       c.status==='approved'
       &&(c.kind==='shared'?holder:c.debtor===data.uid)
      ){
       act=button('Đã chuyển','send_refund',id);
      }

      if(c.status==='sent'&&c.creditor===data.uid){
       act=button('Đã nhận','receive_refund',id);
      }

      return row(
       c.note||c.kind,
       `${who(c.debtor)} → ${who(c.creditor)} · ${status[c.status]}${c.bucket?' · '+c.bucket:''}`,
       money(c.amount),
       act
      );

     }).join('')
   );

   content+=panel(
    'Đã hoàn',

    Object.values(s.claims)
     .filter(c=>c.status==='settled')
     .map(c=>row(
      c.note||c.kind,
      `${who(c.debtor)} → ${who(c.creditor)}`,
      money(c.amount)
     )).join('')
   );

  /* REPORT */

  }else{

   const shared=s.events.filter(
    e=>e.type==='shared_expense'
     &&!e.reversed
     &&e.date.startsWith(month)
   );

   const total=sum(shared.map(e=>e.amount));

   const own=p.events.filter(
    e=>e.type==='expense'
     &&e.date.startsWith(month)
   );

   const categories=Object.fromEntries(
    config.categories.expense.map(c=>[c.id,c.label])
   );

   content=panel(
    'Chi phí chung phát sinh '+month,

    row(
     'Tổng chi',
     'Không gồm góp/hoàn/chuyển tiền',
     money(total)
    )

    +Object.entries(fundCatalog(state.sharedState)).map(([f,name])=>
     row(
      name,'',
      money(sum(
       shared.filter(e=>s.buckets[e.bucket]?.fund===f)
             .map(e=>e.amount)
      ))
     )
    ).join('')
   );

   content+=panel(
    'Chi cá nhân '+month,

    row('Tổng','',money(a.expense))

    +Object.entries(categories).map(([k,l])=>
     row(
      l,'',
      money(sum(
       own.filter(e=>e.category===k)
          .map(e=>e.amount)
      ))
     )
    ).join('')
   );

   content+=panel(
    'Khoản cá nhân được chủ động chia sẻ',

    s.events.filter(
     e=>e.type==='personal_share'
      &&!e.reversed
      &&e.date.startsWith(month)
    ).map(e=>row(
     e.note||e.category,
     who(e.actor)+' · '+e.date,
     money(e.amount)
    )).join('')
   );
  }

  /* MAIN LAYOUT */

  el.innerHTML=`
   <div class="fin-page live-page">

    <header class="fin-header">
     <div>

      <p class="fin-kicker">
       FINANCE ·
       ${data.environment==='cloud'
        ?'FIRESTORE CLOUD'
        :'EMULATOR'}
      </p>

      <h1>Tài chính</h1>

      <p>
       ${data.environment==='cloud'
        ?'Sổ tài chính Cloud.'
        :'Emulator · Dữ liệu thử nghiệm.'}
      </p>

     </div>

     ${button('Làm mới','refresh')}

    </header>

    <div class="fin-filters" style="flex-wrap:wrap">

     ${Object.entries(tabs).map(([k,l])=>`
      <button data-tab="${k}"
       aria-pressed="${k===tab}">
       ${l}
      </button>
     `).join('')}

    </div>

    <label>
     Kỳ đang xem
     <input data-period type="month" value="${esc(month)}">
    </label>

    <p class="live-status"
     role="status"
     aria-live="polite">
     ${esc(msg)}
    </p>

    ${!member
     ?button('Tham gia không gian chung','join')
     :''}

    ${member&&!s.custodian&&data.canCustody
     ?button('Liên kết ngân hàng giữ tiền chung','custody')
     :''}

    <div class="live-end"
     style="flex-wrap:wrap;justify-content:flex-start">

     ${actions.map(x=>button(labels[x],x)).join('')}

    </div>

    ${op?form(p,s):''}

    ${content}

    <p class="fin-note">
     Chỉ xác nhận sau khi đã chuyển/nhận ngoài app.
     Đảo/hủy chỉ để sửa ghi nhầm hoặc khi tiền đã hoàn
     ngoài app; không thực hiện chuyển tiền ngân hàng.
    
    </p>

   </div>`;

  bind();

        queueMicrotask(()=>{
            mountBudget({
                el,
                tab,
                month,
                state,
                today,
                expanded:expandedBudget,
                execute,
                isBusy:()=>busy,
                op,
                esc,
                money,
                fundCatalog
            });
        });

        if(
            tab==='budget' &&
            state.sharedState.members.includes(data.uid)
        ){
            const anchor=el.querySelector(
                '[data-tab="budget"]'
            );

            if(anchor){

                const addFund=document.createElement('button');

                addFund.type='button';
                addFund.className='live-btn';
                addFund.textContent='+ Thêm loại quỹ';

                addFund.onclick=()=>{

                    if(busy)return;

                    const name=window.prompt(
                        'Tên loại quỹ mới'
                    );

                    if(name?.trim()){
                        execute({
                            type:'create_fund',
                            date:todayISO(
                                config.userDefaults.timezone
                            ),
                            name:name.trim()
                        });
                    }
                };

                anchor.insertAdjacentElement(
                    'afterend',
                    addFund
                );
            }
        }
 }

 /* =====================================================
    FORM RENDERER
    ===================================================== */

 function form(p,s){

  const accountOpts=Object.entries(p.accounts)

   .filter(([id,a])=>
    op!=='custody'||a.kind==='bank'
   )

   .map(([id,a])=>
    opt(id,a.name+' · '+money(a.balance))
   )

   .join('')||opt('','Chưa tạo ví',true);

  const field=(l,n,t,v='',extra='')=>`
   <label>
    ${esc(l)}
    <input name="${n}"
     type="${t}"
     value="${esc(v)}"
     ${extra}>
   </label>`;

  const select=(l,n,opts)=>`
   <label>
    ${esc(l)}
    <select name="${n}" required>
     ${opts}
    </select>
   </label>`;

  const acc=(n='account')=>select(
   n==='to'?'Ví nhận':'Ví cá nhân',
   n,
   accountOpts
  );

  const cat=kind=>select(
   'Danh mục',
   'category',
   config.categories[kind]
    .map(c=>opt(c.id,c.label)).join('')
  );

  const period=selectedPeriod||month;

  const existing=selectedFund
   ?s.buckets[period+'_'+selectedFund]
   :undefined;

  let f=field(
   'Ngày ghi nhận',
   'date','date',
   today,
   'required max="'+esc(today)+'"'
  );

  if([
   'account',
   'income',
   'expense',
   'transfer',
   'plan',
   'contribute',
   'shared_expense',
   'shared_advance',
   'partner_advance',
   'old_debt',
   'rollover',
   'opening_shared'
  ].includes(op)){

   f+=field(
    op==='account'
     ?'Số dư cá nhân đầu kỳ'
     :op==='plan'
      ?'Tổng mục tiêu hai người'
      :'Số tiền (VND)',

    'amount',
    'number',

    op==='plan'
     ?(existing?.target??0)
     :op==='account'
      ?0
      :'',

    'required min="'
     +(op==='account'||op==='plan'?0:1)
     +'" step="1"'
   );
  }

  if(op==='account'){

   f+=field(
    'Tên ví','name','text','',
    'required maxlength="120"'
   );

   f+=select(
    'Loại ví','kind',
    opt('bank','Ngân hàng')
    +opt('cash','Tiền mặt')
    +opt('ewallet','Ví điện tử')
   );
  }

  if(
   [
    'custody',
    'income',
    'expense',
    'transfer',
    'contribute',
    'shared_advance',
    'partner_advance',
    'receive_refund'
   ].includes(op)

   ||(
    op==='send_refund'
    &&s.claims[selected]
    &&(
     s.claims[selected].kind!=='shared'
     ||s.claims[selected].creditor===data.uid
    )
   )
  ){
   f+=acc();
  }

  if(op==='transfer'){
   f+=acc('to');
  }

  if(['income','expense','partner_advance'].includes(op)){
   f+=cat(op==='income'?'income':'expense');
  }

  if(['income','expense'].includes(op)){
   f+=`
    <label>
     <input type="checkbox" name="share">
     Chủ động chia sẻ khoản này (không chia sẻ ví)
    </label>`;
  }

  if(bucketOps.has(op)){

   f+=field(
    'Kỳ ngân sách (trọ tháng sau chọn tháng sau)',
    'period','month',period,'required'
   );

   f+=select(
    'Quỹ','fund',
    fundOptions(s,period,selectedFund,op)
   );
  }

  if(op==='rollover'){
   f+=field('Kỳ nhận','toPeriod','month',month,'required');
  }

  if(op==='old_debt'){
   f+=select(
    'Ai nợ ai?','direction',
    opt('owe','Tôi nợ người ấy')
    +opt('lent','Người ấy nợ tôi')
   );
  }

  f+=field('Ghi chú','note','text','','maxlength="500"');

  return `
   <section class="fin-panel" data-r05-editor>

    <div class="fin-tx-header">

     <h2>
      ${esc(labels[op])}
      ${selectedFund?' · '+esc(fundCatalog(state.sharedState)[selectedFund]||''):''}
     </h2>

     ${button('Đóng','cancel')}

    </div>

    <form data-finance-form>

     <div class="live-fields">${f}</div>

     ${bucketOps.has(op)
      ?'<p class="fin-note" data-fund-hint></p>'
      :''}

     <p role="alert" data-error></p>

     <button type="submit" class="live-btn live-primary">
      Xác nhận ghi sổ
     </button>

    </form>
   </section>`;
 }

 /* =====================================================
    REFRESH & EXECUTE
    ===================================================== */

 async function refresh(){
  state=await data.snapshot();
  draw();
 }

 async function execute(cmd){

  if(busy)return;

  busy=true;

  el.querySelectorAll('button,input,select')
   .forEach(x=>x.disabled=true);

  try{

   await data.execute(cmd);

   clearForm();

   msg='Đã ghi vào Firestore '
    +(data.environment==='cloud'?'Cloud.':'Emulator.');

   if(bucketOps.has(cmd.type)&&cmd.period){
    month=cmd.period;
   }

   try{

    await refresh();

   }catch{

    msg='Đã ghi nhưng chưa tải lại được. '
     +'Nhấn Làm mới, không ghi lại.';

    draw();
   }

  }catch(e){

   const err=el.querySelector('[data-error]')
    ||el.querySelector('.live-status');

   err.textContent=e.message;

  }finally{

   busy=false;

   el.querySelectorAll('button,input,select')
    .forEach(x=>x.disabled=false);

   updateFundForm();
  }
 }

 /* =====================================================
    VALIDATE FUND SELECTION
    ===================================================== */

 function updateFundForm(){

  const f=el.querySelector('[data-finance-form]');

  if(!f||!bucketOps.has(op))return;

  const fund=f.elements.namedItem('fund');
  const period=f.elements.namedItem('period');

  const hint=f.querySelector('[data-fund-hint]');
  const submit=f.querySelector('button[type=submit]');

  const b=state.sharedState.buckets[
   period.value+'_'+fund.value
  ];

  if(op!=='plan'&&!b){

   hint.textContent=
    'Kỳ này chưa có quỹ phù hợp. '
    +'Hãy chọn kỳ khác hoặc lập kế hoạch trước.';

   submit.disabled=true;

   return;
  }

  if(b){

   hint.textContent=
    `${fundCatalog(state.sharedState)[fund.value]}`
    +` · Kỳ ${period.value}`
    +` · Đã góp ${money(sum(Object.values(b.paid)))}`
    +` · Còn cần góp ${money(
     (fundingDetails(
                state.sharedState,
                period.value+'_'+fund.value
            ).remaining??0)
    )}`
    +` · Khả dụng ${money(
     available(state.sharedState,period.value+'_'+fund.value)
    )}`;

  }else{

   hint.textContent=
    'Tạo kế hoạch cho '
    +(fundCatalog(state.sharedState)[fund.value]||'quỹ đã chọn')
    +' trong kỳ '+period.value
    +'. Lập kế hoạch không chuyển tiền.';
  }

  submit.disabled=busy||!fund.value||!period.value;
 }

 /* =====================================================
    EVENT BINDINGS
    ===================================================== */

 function bind(){

  for(const b of el.querySelectorAll('[data-tab]')){

   b.onclick=()=>{

    if(!busy){

     tab=b.dataset.tab;

     clearForm();

     msg='';

     draw();
    }
   };
  }

  el.querySelector('input[data-period]').onchange=e=>{

   if(e.target.value&&!busy){

    month=e.target.value;

    clearForm();

    draw();
   }
  };

  for(const b of el.querySelectorAll('[data-op]')){

   b.onclick=async()=>{

    if(busy)return;

    const k=b.dataset.op;

    if(k==='refresh'){

     try{
      await refresh();
     }catch(e){
      msg=e.message;
      draw();
     }

     return;
    }

    if(k==='cancel'){

     clearForm();

     draw();

     return;
    }

    op=k;

    selected=b.dataset.claim;
    selectedFund=b.dataset.fund;
    selectedPeriod=b.dataset.period||month;

    msg='';

    draw();

    el.querySelector('[data-r05-editor]')
     ?.scrollIntoView({
      block:'nearest',
      behavior:'smooth'
     });
   };
  }

  const f=el.querySelector('[data-finance-form]');

  if(!f)return;

  if(bucketOps.has(op)){

   const fund=f.elements.namedItem('fund');
   const period=f.elements.namedItem('period');

   const updatePlanAmount=()=>{

    if(op==='plan'){

     const b=state.sharedState.buckets[
      period.value+'_'+fund.value
     ];

     f.elements.namedItem('amount').value=b?.target??0;
    }
   };

   period.onchange=()=>{

    const prev=fund.value;

    fund.innerHTML=fundOptions(
     state.sharedState,
     period.value,
     prev,
     op
    );

    if(Array.from(fund.options).some(o=>o.value===prev)){
     fund.value=prev;
    }

    updatePlanAmount();
    updateFundForm();
   };

   fund.onchange=()=>{

    updatePlanAmount();
    updateFundForm();
   };

   updateFundForm();
  }

  f.onsubmit=e=>{

   e.preventDefault();

   if(busy)return;

   const cmd=Object.fromEntries(new FormData(f));

   if('amount'in cmd){
    cmd.amount=Number(cmd.amount);
   }

   cmd.share=cmd.share==='on';
   cmd.type=op;
   cmd.claim=selected;

   if(
    bucketOps.has(op)
    &&op!=='plan'
    &&!state.sharedState.buckets[cmd.period+'_'+cmd.fund]
   ){

    f.querySelector('[data-error]').textContent=
     'Lập kế hoạch đúng quỹ và kỳ trước khi thực hiện.';

    return;
   }

   if(
    ['reverse','reverse_shared','reverse_contribution']
     .includes(op)

    &&!window.confirm(
     'Chỉ đảo/hủy nếu ghi nhầm hoặc đã hoàn tiền ngoài app. '
     +'Tiếp tục?'
    )
   ){
    return;
   }

   execute(cmd);
  };
 }

 draw();
}
