// R02 UI: mock-only; never imports Firebase or writes to persistent storage.
import {esc} from '../lib/html.js';
import {formatVND as money} from '../lib/money.js';
import {todayISO,monthOf} from '../lib/date.js';
const opt=(value,label,selected)=>`<option value="${esc(value)}" ${value===selected?'selected':''}>${esc(label)}</option>`;
const kinds={account:{cash:'Tiền mặt',bank:'Ngân hàng',ewallet:'Ví điện tử'},fund:{bill:'Hóa đơn',spending:'Chi tiêu',saving:'Tiết kiệm',date:'Hẹn hò'}};
const panel=(title,body,action='')=>`<section class="fin-panel"><div class="fin-tx-header"><h2>${title}</h2>${action}</div>${body||'<p class="fin-empty">Chưa có dữ liệu</p>'}</section>`;
const btn=(label,action,id='',primary=false)=>`<button type="button" class="r02-btn ${primary?'r02-primary':''}" data-r02-action="${action}" data-id="${esc(id)}">${label}</button>`;
const row=(label,sub,value,actions='')=>`<div class="fin-row"><div>${esc(label)}<small>${esc(sub)}</small></div><div class="r02-row-end"><strong>${esc(value)}</strong>${actions}</div></div>`;
export function renderFinanceR02({el,config,data}) {
  const preview=data.getFinancePreview();
  const today=todayISO(config.userDefaults.timezone), month=monthOf(today), windowDays=config.app.finance.upcoming_bill_window_days;
  let actor='u1',scope='shared',editor=null,notice='',filter='all';
  const labels=new Map([...config.categories.expense,...config.categories.income].map(c=>[c.id,`${c.icon} ${c.label}`]));
  const getView=()=>preview.view(actor,scope,month,today,windowDays);
  function draw() {
    const {accounts,funds,transactions,summary,totals}=getView();
    const editItem=(kind,r)=>r.owner===actor?btn('Sửa',kind,r.id):'';
    const accountRows=accounts.map(a=>row(a.name,kinds.account[a.kind],money(a.balance),editItem('account',a))).join('');
    const fundRows=funds.map(f=>row(f.name,kinds.fund[f.kind]+(f.target_amount!==undefined?' · Mục tiêu '+money(f.target_amount):''),money(f.reserved_amount),editItem('fund',f))).join('');
    const billRows=totals.upcoming.map(u=>row(u.bill.name,u.dueDate+(u.overdue?' · Quá hạn':''),money(u.bill.amount))).join('');
    const catRows=Object.entries(summary.by_category).sort((a,b)=>b[1]-a[1]).map(([id,amount])=>`<div class="fin-category"><div>${esc(labels.get(id)??id)}<strong>${money(amount)}</strong></div><div class="fin-track"><span style="width:${summary.total_expense?Math.min(100,100*amount/summary.total_expense):0}%"></span></div></div>`).join('');
    const txRows=[...transactions].sort((a,b)=>b.date.localeCompare(a.date)).filter(t=>filter==='all'||t.type===filter).map(t=>row(t.merchant||t.note||labels.get(t.category)||t.category,`${t.date} · ${t.owner==='u1'?'A':'B'} · ${t.visibility==='shared'?'Chia sẻ':'Riêng tư'}${t.fixture?' · Mẫu':''}`,`${t.type==='expense'?'−':'+'}${money(t.amount)}`,!t.fixture&&t.owner===actor?btn('Sửa','tx',t.id)+btn('Xóa','delete',t.id):'')).join('');
    el.innerHTML=`<div class="fin-page r02-page"><header class="fin-header"><div><p class="fin-kicker">OUR MONEY · ${esc(month)}</p><h1>Tài chính</h1><p>Những khoản nhỏ, những kế hoạch lớn.</p></div>${btn('+ Giao dịch','tx','',true)}</header>
    <div class="r02-switch"><div class="fin-filters" role="group" aria-label="Không gian tài chính"><button type="button" data-r02-scope="personal" aria-pressed="${scope==='personal'}">Của tôi</button><button type="button" data-r02-scope="shared" aria-pressed="${scope==='shared'}">Của hai đứa</button></div><label class="r02-person">Thử vai <select data-r02-actor>${opt('u1','Thành viên A',actor)}${opt('u2','Thành viên B',actor)}</select></label></div>
    <p class="fin-note">R02 · Mock trong bộ nhớ · Chỉ dữ liệu giả, tải lại sẽ mất thay đổi. ${scope==='shared'?'Số dư chung và các giao dịch được chia sẻ (kể cả chi từ ví riêng) là hai phạm vi khác nhau.':'Chỉ ví, quỹ và giao dịch cá nhân của thành viên đang thử.'}</p>
    <div data-r02-notice role="status" class="r02-notice">${esc(notice)}</div><div data-r02-editor>${editor?formHTML(accounts,transactions,funds):''}</div>
    <div class="fin-top"><section class="fin-hero"><p>Tiền thực sự tiêu được · ${scope==='shared'?'Chung':'Cá nhân'}</p><div class="fin-value">${money(totals.spendable)}</div><small>Trừ hóa đơn trong ${esc(windowDays)} ngày tới</small><div class="fin-hero-detail"><div><small>Tổng số dư</small><strong>${money(totals.total)}</strong></div><div><small>Giữ cho hóa đơn</small><strong>${money(totals.reserved)}</strong></div></div></section><div class="fin-stats">${panel('Thu tháng này',`<div class="fin-stat fin-income">${money(summary.total_income)}</div>`)}${panel('Chi tháng này',`<div class="fin-stat fin-expense">${money(summary.total_expense)}</div>`)}</div></div>
    <div class="fin-grid">${panel('Tài khoản',accountRows,btn('+ Thêm','account'))}${panel('Hóa đơn sắp tới',billRows)}${panel('Chi theo danh mục',catRows)}${panel('Quỹ',fundRows,btn('+ Thêm','fund'))}</div>
    ${panel('Giao dịch tháng này',txRows,`<select aria-label="Lọc giao dịch" data-r02-filter>${opt('all','Tất cả',filter)}${opt('expense','Chi',filter)}${opt('income','Thu',filter)}</select>`)}<p class="fin-note">Quỹ chưa trừ khỏi spendable. Giao dịch mẫu ban đầu chỉ đọc; số dư là snapshot mẫu. Chưa hỗ trợ chuyển khoản, góp quỹ, thanh toán hóa đơn hoặc phân quyền thật.</p></div>`;
    bind();
  }
  function formHTML(accounts,txs,funds) {
    const {kind,id}=editor;
    const old=(kind==='tx'?txs:kind==='account'?accounts:funds).find(x=>x.id===id)??{};
    const field=(label,name,value,type='text',extra='')=>`<label>${label}<input name="${name}" type="${type}" value="${esc(value??'')}" ${extra}></label>`;
    let content='';
    if(kind==='tx') {
      if(!accounts.length&&!old.id) return `<section class="fin-panel"><p>Hãy tạo tài khoản trong không gian này trước.</p>${btn('Tạo tài khoản','account')}${btn('Đóng','cancel')}</section>`;
      // Shared-view edit of own personal transaction uses personal accounts only.
      const txScope=old.scope??scope;
      const choices=txScope===scope?accounts:preview.view(actor,txScope,month,today,windowDays).accounts;
      const type=old.type??'expense';
      content=`<label>Loại<select name="type">${opt('expense','Chi',type)}${opt('income','Thu',type)}</select></label>${field('Số tiền (VND)','amount',old.amount,'number','required min="1" step="1" inputmode="numeric"')}
      <label>Tài khoản<select name="account_id" required>${choices.map(a=>opt(a.id,a.name,old.account_id)).join('')}</select></label><label>Danh mục<select name="category" required>${config.categories[type].map(c=>opt(c.id,`${c.icon} ${c.label}`,old.category)).join('')}</select></label>
      ${field('Ngày','date',old.date??today,'date',`required min="${month}-01" max="${today}"`)}<label>Hiển thị<select name="visibility">${txScope==='personal'?opt('private','Chỉ mình tôi',old.visibility??'private'):''}${opt('shared','Chia sẻ với nhau',old.visibility??(txScope==='personal'?'private':'shared'))}</select></label><label class="r02-wide">Ghi chú<input name="note" value="${esc(old.note??'')}"></label>`;
    } else {
      content=field('Tên','name',old.name,'text','required')+`<label>Loại<select name="kind">${Object.entries(kinds[kind]).map(([k,v])=>opt(k,v,old.kind)).join('')}</select></label>`;
      if(!id) content+=field(kind==='account'?'Số dư ban đầu (VND)':'Số tiền quỹ mẫu (VND)',kind==='account'?'balance':'reserved_amount',0,'number','required min="0" step="1" inputmode="numeric"');
      if(kind==='fund') content+=field('Mục tiêu (VND, tùy chọn)','target_amount',old.target_amount,'number','min="0" step="1"');
    }
    return `<section class="fin-panel r02-form-panel"><div class="fin-tx-header"><h2>${id?'Chỉnh sửa':'Thêm'} ${kind==='tx'?'giao dịch':kind==='account'?'tài khoản':'quỹ'}</h2>${btn('Đóng','cancel')}</div><form data-r02-form><div class="r02-fields">${content}</div><p class="r02-error" role="alert"></p><button class="r02-btn r02-primary" type="submit">Lưu thử</button></form></section>`;
  }
  function bind() {
    if(!el.querySelectorAll) return;
    for(const b of el.querySelectorAll('[data-r02-scope]')) b.onclick=()=>{scope=b.dataset.r02Scope;editor=null;notice='';draw();};
    el.querySelector('[data-r02-actor]').onchange=e=>{actor=e.target.value;editor=null;notice='';draw();};
    el.querySelector('[data-r02-filter]').onchange=e=>{filter=e.target.value;draw();};
    for(const b of el.querySelectorAll('[data-r02-action]')) b.onclick=()=>{
      const action=b.dataset.r02Action,id=b.dataset.id;
      if(action==='cancel') editor=null;
      else if(action==='delete') {if(!globalThis.confirm('Xóa giao dịch mẫu và hoàn lại thay đổi số dư?'))return;try{preview.deleteTransaction(actor,id);notice='Đã xóa giao dịch mẫu.';}catch(e){notice=e.message;} editor=null;}
      else {editor={kind:action,id};notice='';}
      draw(); if(editor) el.querySelector('[data-r02-editor] input, [data-r02-editor] select')?.focus();
    };
    const form=el.querySelector('[data-r02-form]'); if(!form)return;
    const type=form.elements.namedItem('type');
    if(type) type.onchange=()=>{form.elements.namedItem('category').innerHTML=config.categories[type.value].map(c=>opt(c.id,`${c.icon} ${c.label}`)).join('');};
    form.onsubmit=e=>{e.preventDefault(); const f=Object.fromEntries(new FormData(form)); const {kind,id}=editor;
      try {
        if(kind==='tx') {f.amount=Number(f.amount);preview.saveTransaction(actor,f,config.categories,id||undefined);}
        else {f.scope=scope;for(const key of ['balance','reserved_amount','target_amount']) if(key in f) {if(f[key]==='')delete f[key];else f[key]=Number(f[key]);}if(kind==='account')preview.saveAccount(actor,f,id||undefined);else preview.saveFund(actor,f,id||undefined);}
        editor=null;notice='Đã lưu thay đổi trong phiên demo.';draw();
      } catch(err) {form.querySelector('.r02-error').textContent=err.message;}
    };
  }
  draw();
}
