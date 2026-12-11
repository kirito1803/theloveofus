import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

const apply=process.argv.includes('--apply');
const edits=new Map();

const read=p=>fs.readFileSync(p,'utf8')
    .replace(/^\uFEFF/,'');

function once(s,re,to){
    const n=[...s.matchAll(
        new RegExp(re.source,re.flags.replace('g','')+'g')
    )].length;

    if(n!==1)
        throw Error('Source mismatch: '+re+' ('+n+')');

    return s.replace(re,to);
}

function patch(p,fn){
    edits.set(p,fn(read(p)));
}

// ====================================================
// MONTH UTILITIES
// ====================================================

function nextMonth(m){
    const [y,n]=m.split('-').map(Number);

    return `${n===12?y+1:y}-${String(
        n===12?1:n+1
    ).padStart(2,'0')}`;
}

// ====================================================
// BUDGET UI
// ====================================================

function renderBudget({
    s,member,holder,month,uid,expanded,
    esc,money,fundCatalog,available,outstanding,
    button,sum
}){
    const funds=Object.entries(fundCatalog(s));

    const planned=funds.filter(
        ([f])=>s.buckets[month+'_'+f]
    );

    const dest=nextMonth(month);

    const remaining=planned.filter(
        ([f])=>!s.buckets[dest+'_'+f]
    ).length;

    const action=(label,kind,f='')=>`
        <button type="button"
            class="live-btn"
            data-budget-action="${kind}"
            data-fund="${esc(f)}">
            ${esc(label)}
        </button>`;

    const toolbar=member?`
        <div class="live-end"
            style="justify-content:flex-start;
            flex-wrap:wrap;gap:8px;margin:0 0 18px">

            ${action('+ Thêm loại quỹ','new')}

            ${action(
                planned.length
                ?'Chỉnh kế hoạch tháng'
                :'Lập kế hoạch tháng',
                'all'
            )}

            ${remaining
                ?action('Sao chép sang '+dest,'copy')
                :''
            }
        </div>`:'';

    return toolbar+funds.map(([f,name])=>{

        const k=month+'_'+f;
        const b=s.buckets[k];

        const paid=b?sum(Object.values(b.paid)):0;
        const mine=b?.paid[uid]??0;
        const carry=b?.carry??0;

        const need=b
            ?Math.max(0,b.target-carry-paid)
            :0;

        const expected=b
            ?Math.max(0,b.target-carry)
            :0;

        const split=expected%2
            ?money(Math.floor(expected/2))+
                ' – '+money(Math.ceil(expected/2))
            :money(expected/2);

        const sent=Object.values(s.contributions)
            .filter(c=>c.bucket===k&&c.status==='sent');

        const pending=u=>sum(
            sent.filter(c=>
                u?c.sender===uid:c.sender!==uid
            ).map(c=>c.amount)
        );

        const line=(label,value,sub='')=>`
            <div class="fin-row">
                <div>
                    ${esc(label)}
                    ${sub?`<small>${esc(sub)}</small>`:''}
                </div>
                <strong>${esc(value)}</strong>
            </div>`;

        let buttons=member?action(
            b?'Sửa kế hoạch':'Lập kế hoạch',
            'one',f
        ):'';

        if(b&&member&&s.custodian){

            buttons+=button(
                'Góp quỹ','contribute','',f,month
            );

            if(available(s,k)>0){
                buttons+=button(
                    'Chuyển dư sang kỳ sau',
                    'rollover','',f,month
                );
            }

            if(
                holder&&b.cash===0&&b.carry===0&&
                Object.keys(b.paid).length===0&&
                !s.events.some(
                    e=>e.bucket===k&&e.type!=='plan'
                )&&
                !Object.values(s.claims).some(
                    c=>c.bucket===k
                )
            ){
                buttons+=button(
                    'Nhập đầu kỳ',
                    'opening_shared','',f,month
                );
            }
        }

        return `
            <details
                data-budget-detail="${esc(k)}"
                ${expanded.has(k)?'open':''}
                style="border-top:1px solid
                var(--border-subtle);padding:14px 0">

                <summary style="cursor:pointer">

                    <strong>${esc(name)}</strong>

                    <span style="float:right;font-weight:600">
                        ${esc(b?money(available(s,k)):'—')}
                    </span>

                    <small style="display:block;
                        margin:6px 0 0 18px;opacity:.8">

                        ${esc(b
                            ?'Mục tiêu '+money(b.target)+
                             ' · Đã góp '+money(paid)+
                             ' · Còn góp '+money(need)
                            :'Chưa lập kế hoạch'
                        )}

                    </small>

                    ${b?.note?`
                        <small style="display:block;
                            margin:4px 0 0 18px;
                            white-space:pre-wrap;
                            overflow-wrap:anywhere">
                            ${esc(b.note)}
                        </small>
                    `:''}

                </summary>

                <div style="margin:10px 0 0 18px;
                    padding-left:14px;
                    border-left:2px solid
                    var(--border-default)">

                    ${b?
                        line('Mỗi người dự kiến',split)+
                        line(
                            'Bạn đã góp',
                            money(mine),
                            pending(true)
                            ?'Đang chờ nhận '+money(pending(true))
                            :''
                        )+
                        line(
                            'Người còn lại đã góp',
                            money(paid-mine),
                            pending(false)
                            ?'Đang chờ nhận '+money(pending(false))
                            :''
                        )+
                        line('Dư chuyển kỳ',money(carry))+
                        line('Chờ hoàn',money(outstanding(s,k)))
                        :''
                    }

                    <div class="live-end"
                        style="justify-content:flex-start;
                        flex-wrap:wrap;gap:8px;padding-top:8px">

                        ${buttons}

                    </div>
                </div>
            </details>`;
    }).join('');
}

// ====================================================
// POPUP CONTROLLER
// ====================================================

function mountBudget({
    el,tab,month,state,today,expanded,
    execute,isBusy,op,esc,money,fundCatalog
}){
    // Only show month selector in Statistics.

    const period=el.querySelector('input[data-period]');

    if(period){
        const label=period.closest('label')||period;
        label.style.display=tab==='report'?'':'none';
    }

    if(tab!=='budget')return;

    // Remove old duplicate toolbar actions.

    for(const b of el.querySelectorAll('button')){
        if(
            (b.dataset.op==='plan'&&!b.dataset.fund)||
            (
                !b.dataset.budgetAction&&
                b.textContent.trim()==='+ Thêm loại quỹ'
            )
        )b.remove();
    }

    // Preserve open/closed state during refresh.

    for(const d of el.querySelectorAll(
        '[data-budget-detail]'
    )){
        d.ontoggle=()=>{
            if(d.open)
                expanded.add(d.dataset.budgetDetail);
            else
                expanded.delete(d.dataset.budgetDetail);
        };
    }

    const s=state.sharedState;
    const catalog=fundCatalog(s);
    const dest=nextMonth(month);

    for(const b of el.querySelectorAll(
        '[data-budget-action]'
    )){
        b.onclick=()=>{

            if(isBusy()||op)return;

            const kind=b.dataset.budgetAction;
            const fid=b.dataset.fund;

            const fields=(f,name)=>{

                const v=s.buckets[month+'_'+f];

                return `
                    <fieldset data-plan="${esc(f)}"
                        style="display:grid;gap:8px;
                        margin:0 0 12px;padding:12px;
                        border:1px solid var(--border-default);
                        border-radius:8px">

                        <legend>${esc(name)}</legend>

                        <label>
                            Mục tiêu (VND)
                            <input name="amount"
                                type="number"
                                min="0" step="1"
                                placeholder="Bỏ trống nếu chưa lập"
                                value="${esc(v?.target??'')}">
                        </label>

                        <label>
                            Ghi chú
                            <textarea name="note"
                                maxlength="500"
                                rows="2">${esc(v?.note??'')}</textarea>
                        </label>

                    </fieldset>`;
            };

            const copy=Object.entries(s.buckets).filter(
                ([,v])=>v.period===month&&
                    !s.buckets[dest+'_'+v.fund]
            );

            const dlg=document.createElement('dialog');

            dlg.className='fin-budget-dialog';

            const panel=el.querySelector('.fin-panel')||el;

            dlg.style.cssText=`
                width:min(560px,92vw);
                max-height:85vh;
                overflow:auto;
                border:1px solid var(--border-default);
                border-radius:14px;
                padding:20px;
                background:${getComputedStyle(panel).backgroundColor};
                color:${getComputedStyle(panel).color};
            `;

            dlg.innerHTML=`
                <style>
                    .fin-budget-dialog::backdrop{
                        background:#0009;
                    }

                    .fin-budget-dialog label{
                        display:grid;
                        gap:6px;
                    }

                    .fin-budget-dialog input,
                    .fin-budget-dialog textarea{
                        width:100%;
                        box-sizing:border-box;
                        background:transparent;
                        color:inherit;
                        border:1px solid var(--border-default);
                        border-radius:6px;
                        padding:8px;
                    }

                    .fin-budget-dialog textarea{
                        resize:vertical;
                    }
                </style>

                <form>

                    <h2>${
                        kind==='new'
                        ?'Thêm loại quỹ'
                        :kind==='copy'
                        ?'Sao chép kế hoạch '+esc(month)+
                            ' → '+esc(dest)
                        :'Kế hoạch tháng '+esc(month)
                    }</h2>

                    ${
                        kind==='new'?`
                            <div style="display:grid;gap:12px">

                                <label>
                                    Tên quỹ
                                    <input name="name"
                                        required
                                        maxlength="80"
                                        autofocus>
                                </label>

                                <label>
                                    Mục tiêu tháng này
                                    (không bắt buộc)

                                    <input name="amount"
                                        type="number"
                                        min="0" step="1"
                                        placeholder="VND">
                                </label>

                                <label>
                                    Ghi chú kế hoạch

                                    <textarea name="note"
                                        maxlength="500"
                                        rows="3"></textarea>
                                </label>

                            </div>
                        `:kind==='copy'?`

                            <p>
                                Chỉ sao chép mục tiêu và ghi chú.
                                Không chuyển số dư, khoản góp
                                hoặc công nợ.
                                Quỹ đã lập ở tháng sau
                                được giữ nguyên.
                            </p>

                            ${copy.map(([,v])=>`
                                <p>
                                    ${esc(catalog[v.fund]??v.fund)}
                                    · ${esc(money(v.target))}
                                </p>
                            `).join('')}

                        `:Object.entries(catalog)
                            .filter(([f])=>
                                kind!=='one'||f===fid
                            )
                            .map(([f,n])=>fields(f,n))
                            .join('')
                    }

                    <p data-error role="alert"
                        style="color:var(--danger,#e86d6d)">
                    </p>

                    <div class="live-end" style="gap:8px">

                        <button type="button"
                            class="live-btn" data-close>
                            Hủy
                        </button>

                        <button type="submit"
                            class="live-btn live-primary">
                            ${kind==='copy'?'Sao chép':'Lưu'}
                        </button>

                    </div>

                </form>
            `;

            el.append(dlg);

            dlg.addEventListener(
                'close',()=>dlg.remove(),{once:true}
            );

            dlg.querySelector('[data-close]').onclick=()=>{
                if(!isBusy())dlg.close();
            };

            dlg.addEventListener('cancel',e=>{
                if(isBusy())e.preventDefault();
            });

            const form=dlg.querySelector('form');
            const error=dlg.querySelector('[data-error]');

            form.onsubmit=e=>{

                e.preventDefault();

                if(isBusy())return;

                try{

                    let cmd={date:today};

                    if(kind==='new'){

                        const fd=new FormData(form);

                        const name=String(
                            fd.get('name')
                        ).trim();

                        const amount=String(fd.get('amount'));

                        const note=String(
                            fd.get('note')
                        ).trim();

                        if(!name)
                            throw Error('Nhập tên quỹ');

                        if(!amount&&note)
                            throw Error(
                                'Nhập mục tiêu để lưu ghi chú kế hoạch'
                            );

                        cmd={
                            ...cmd,
                            type:'create_fund',
                            name,
                            ...(amount!==''?{
                                amount:Number(amount),
                                period:month,
                                note
                            }:{})
                        };

                    }else if(kind==='copy'){

                        cmd={
                            ...cmd,
                            type:'copy_plans',
                            period:month,
                            toPeriod:dest
                        };

                    }else{

                        const plans=[];

                        for(const f of form.querySelectorAll(
                            '[data-plan]'
                        )){
                            const fund=f.dataset.plan;
                            const raw=f.querySelector('input').value;

                            const note=f.querySelector(
                                'textarea'
                            ).value.trim();

                            const old=s.buckets[month+'_'+fund];

                            if(raw===''){
                                if(old||note)
                                    throw Error('Nhập mục tiêu hợp lệ');
                                continue;
                            }

                            const amount=Number(raw);

                            if(
                                !Number.isSafeInteger(amount)||
                                amount<0
                            )throw Error('Mục tiêu không hợp lệ');

                            if(
                                !old||
                                old.target!==amount||
                                (old.note??'')!==note
                            ){
                                plans.push({
                                    fund,amount,note
                                });
                            }
                        }

                        if(!plans.length){
                            dlg.close();
                            return;
                        }

                        cmd={
                            ...cmd,
                            type:'plan_batch',
                            period:month,
                            plans
                        };
                    }

                    execute(cmd);

                }catch(e){
                    error.textContent=e.message;
                }
            };

            dlg.showModal();
        };
    }
}

// ====================================================
// PATCH EXISTING SOURCE
// ====================================================

const ui='web/src/pages/finance.js';
const ledger='web/src/lib/finance-ledger.js';
const model='web/src/lib/finance-r05-model.js';
const helper='web/src/pages/finance-budget.js';

if(fs.existsSync(helper))
    throw Error('Budget helper already exists');

// 1. Persist notes in monthly buckets.

patch(ledger,s=>{

    if(!s.includes('export const fundCatalog'))
        throw Error('Fund catalog patch required');

    return once(
        s,
        /target,cash:prev\?\.cash\?\?0/,
        "target,note:cmd.note===undefined?(prev?.note??''):note,cash:prev?.cash??0"
    );
});

// 2. Add batch planning and copy commands.

patch(model,s=>{

    s=once(
        s,
        /const kinds\s*=\s*new Set\(\[/,
        "const kinds=new Set(['plan_batch','copy_plans',"
    );

    s=once(
        s,
        /const keys\s*=\s*new Set\(\[/,
        "const keys=new Set(['plans',"
    );

    s=once(
        s,
        /if\(k==='amount'\)/,
        `if(k==='plans')fail(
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
        else if(k==='amount')`
    );

    s=once(
        s,
        /return cmd;/,
        `if(['plan_batch','copy_plans'].includes(cmd.type))
            fail(
                /^\\d{4}-(0[1-9]|1[0-2])$/.test(cmd.period)&&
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
                /^\\d{4}-(0[1-9]|1[0-2])$/.test(cmd.period)&&
                cmd.id.length<=90,
                'Kỳ hoặc ID không hợp lệ'
            );

        return cmd;`
    );

    return once(
        s,
        /let next;\s*if\(!\[/,
        `let next;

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
                        !Object.hasOwn(
                            s0.buckets,
                            target+'_'+v.fund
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

        }else if(![`
    );
});

// 3. Integrate budget module without replacing other tabs.

patch(ui,s=>{

    s="import {renderBudget,mountBudget} from './finance-budget.js';\n"+s;

    s=once(
        s,
        /function fundRows\(s,\s*member,\s*holder\)\s*\{/,
        `const expandedBudget=new Set();

        function fundRows(s,member,holder){

            if(tab==='budget')return renderBudget({
                s,member,holder,month,
                uid:data.uid,
                expanded:expandedBudget,
                esc,money,fundCatalog,
                available,outstanding,button,sum
            });`
    );

    s=once(
        s,
        /function draw\(\)\s*\{/,
        `function draw(){
            if(tab!=='report')
                month=today.slice(0,7);`
    );

        return once(
        s,
        /\bbind\(\s*\)\s*;/,
        `bind();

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
        });`
    );
});

// 4. Generate independent budget UI module.

edits.set(
    helper,
    `${nextMonth.toString()}\n`+
    `export ${renderBudget.toString()}\n`+
    `export ${mountBudget.toString()}\n`
);

// ====================================================
// VALIDATION
// ====================================================

for(const [p,s] of edits){

    const r=spawnSync(
        process.execPath,
        ['--input-type=module','--check'],
        {
            input:s,
            encoding:'utf8'
        }
    );

    if(r.status!==0)
        throw Error(p+'\n'+r.stderr);

    console.log('PATCH',p);
}

if(!apply){
    console.log('DRY RUN OK — no writes');
    process.exit(0);
}

// ====================================================
// BACKUP / APPLY / TEST / ROLLBACK
// ====================================================

const backup=path.join(
    '.local','budget-ui-'+Date.now()
);

for(const p of edits.keys()){

    if(fs.existsSync(p)){

        const d=path.join(backup,p);

        fs.mkdirSync(
            path.dirname(d),
            {recursive:true}
        );

        fs.copyFileSync(p,d);
    }
}

try{

    for(const [p,s] of edits)
        fs.writeFileSync(p,s,'utf8');

    const r=spawnSync(
        process.execPath,
        ['--test'],
        {stdio:'inherit'}
    );

    if(r.status!==0)
        throw Error('Tests failed');

}catch(e){

    for(const p of edits.keys()){

        const d=path.join(backup,p);

        if(fs.existsSync(d))
            fs.copyFileSync(d,p);
        else if(fs.existsSync(p))
            fs.unlinkSync(p);
    }

    throw e;
}

console.log('PATCH OK — backup:',backup);

