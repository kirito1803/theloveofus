import {activeFundCatalog,fundingDetails} from '../lib/finance-ledger.js';

function manageFunds({
    el,state,today,execute,isBusy,
    esc,fundCatalog
}){

    const s=state.sharedState;
    const catalog=fundCatalog(s);

    const funds=Object.entries(catalog);

    if(!funds.length){
        window.alert('Chưa có loại quỹ nào.');
        return;
    }

    const dlg=document.createElement('dialog');

    dlg.className='fin-budget-dialog';

    const panel=el.querySelector('.fin-panel')||el;

    dlg.style.cssText=`
        border:1px solid var(--border-default);
        background:${getComputedStyle(panel).backgroundColor};
        color:${getComputedStyle(panel).color};
    `;

    dlg.innerHTML=`
        <form>

            <h2>Quản lý quỹ</h2>

            <section
                style="display:grid;gap:16px">

                <label>
                    Loại quỹ

                    <select name="fund" required>

                        ${funds.map(([id,name])=>`
                            <option value="${esc(id)}">
                                ${esc(name)}
                                ${
                                    Object.hasOwn(
                                        s.archivedFunds??{},
                                        id
                                    )
                                    ?' — Đã lưu trữ'
                                    :''
                                }
                            </option>
                        `).join('')}

                    </select>
                </label>

                <div data-fund-status
                    style="font-size:13px;opacity:.75">
                </div>

                <label>
                    Thao tác

                    <select name="operation"></select>

                </label>

                <label data-rename>
                    Tên quỹ mới

                    <input name="name"
                        maxlength="80"
                        autocomplete="off">
                </label>

                <div data-description
                    style="font-size:13px;
                    line-height:1.65;
                    opacity:.8">
                </div>

            </section>

            <p data-error role="alert"
                style="color:#e86d6d">
            </p>

            <div class="live-end">

                <button type="button"
                    class="live-btn"
                    data-close>
                    Hủy
                </button>

                <button type="submit"
                    class="live-btn live-primary">
                    Xác nhận
                </button>

            </div>

        </form>`;

    el.append(dlg);

    polishDialog(dlg,'manage');

    const subtitle=dlg.querySelector(
        '.budget-modal-header p'
    );

    if(subtitle)
        subtitle.textContent=
            'Đổi tên, lưu trữ hoặc khôi phục loại quỹ.';

    const style=document.createElement('style');

    style.textContent=`
        .fin-budget-polished select{
            width:100%;
            min-height:44px;
            box-sizing:border-box;
            padding:10px 12px;
            border-radius:11px;
            border:1px solid
                color-mix(
                    in srgb,
                    currentColor 15%,
                    transparent
                );
            background:transparent;
            color:inherit;
            font:inherit;
        }

        .fin-budget-polished select option{
            color:CanvasText;
            background:Canvas;
        }

        .fin-budget-polished .budget-delete{
            background:#b94747!important;
            border-color:#b94747!important;
        }
    `;

    dlg.append(style);

    const form=dlg.querySelector('form');

    const fund=form.elements.namedItem('fund');
    const operation=form.elements.namedItem('operation');
    const name=form.elements.namedItem('name');

    const rename=form.querySelector('[data-rename]');
    const description=form.querySelector('[data-description]');
    const status=form.querySelector('[data-fund-status]');
    const save=form.querySelector('[type="submit"]');
    const error=form.querySelector('[data-error]');

    const belongs=(b,id)=>
        typeof b==='string'&&
        b.slice(8)===id&&
        /^\d{4}-\d{2}_/.test(b);

    function inspect(){

        const id=fund.value;

        const buckets=Object.entries(s.buckets)
            .filter(([k,v])=>
                v.fund===id||belongs(k,id)
            );

        const archived=Object.hasOwn(
            s.archivedFunds??{},
            id
        );

        const cash=buckets.reduce(
            (n,[,b])=>n+b.cash,
            0
        );

        const used=buckets.length>0||

            s.events.some(e=>
                belongs(e.bucket,id)||
                belongs(e.to,id)
            )||

            Object.values(s.contributions)
                .some(c=>belongs(c.bucket,id))||

            Object.values(s.claims)
                .some(c=>belongs(c.bucket,id));

        const pending=
            Object.values(s.contributions)
                .some(c=>
                    belongs(c.bucket,id)&&
                    c.status==='sent'
                )||

            Object.values(s.claims)
                .some(c=>
                    belongs(c.bucket,id)&&
                    ['pending','approved','sent']
                        .includes(c.status)
                );

        return {
            archived,cash,used,pending,
            periods:buckets.length
        };
    }

    function updateOperation(){

        const x=inspect();
        const op=operation.value;

        rename.style.display=
            op==='rename_fund'?'grid':'none';

        name.required=op==='rename_fund';

        save.classList.toggle(
            'budget-delete',
            op==='delete_fund'
        );

        save.textContent={
            rename_fund:'Lưu tên mới',
            archive_fund:'Lưu trữ quỹ',
            restore_fund:'Khôi phục quỹ',
            delete_fund:'Xóa quỹ'
        }[op];

        description.textContent={

            rename_fund:
                'Giữ nguyên ID, kế hoạch, số dư và toàn bộ lịch sử.',

            archive_fund:
                'Ẩn khỏi kế hoạch mới. Lịch sử tài chính vẫn được giữ lại.',

            restore_fund:
                'Đưa quỹ trở lại danh sách đang sử dụng.',

            delete_fund:
                'Chỉ xóa loại quỹ chưa có kế hoạch hoặc giao dịch.'
        }[op];

        if(
            op==='archive_fund'&&
            (x.cash!==0||x.pending)
        ){
            description.textContent=
                'Quỹ còn tiền hoặc công nợ. Cần xử lý hết trước khi lưu trữ.';
        }

        save.disabled=
            isBusy()||

            (
                op==='archive_fund'&&
                (x.cash!==0||x.pending)
            )||

            (
                op==='delete_fund'&&x.used
            );

        error.textContent='';
    }

    function updateFund(){

        const x=inspect();

        const actions=[
            ['rename_fund','Đổi tên quỹ'],

            x.archived
            ?['restore_fund','Khôi phục quỹ']
            :['archive_fund','Lưu trữ quỹ'],

            ...(
                x.used?[]:[
                    ['delete_fund','Xóa quỹ']
                ]
            )
        ];

        operation.innerHTML=actions.map(
            ([v,label])=>
                '<option value="'+esc(v)+'">'+
                esc(label)+'</option>'
        ).join('');

        name.value=catalog[fund.value];

        status.textContent=
            (x.archived?'Đã lưu trữ':'Đang hoạt động')+
            ' · '+x.periods+' kỳ ngân sách'+
            ' · Số dư '+x.cash.toLocaleString('vi-VN')+
            ' đ';

        updateOperation();
    }

    fund.onchange=updateFund;
    operation.onchange=updateOperation;

    form.querySelector('[data-close]').onclick=()=>{
        if(!isBusy())dlg.close();
    };

    dlg.addEventListener('close',()=>{
        dlg.remove();
    },{once:true});

    dlg.addEventListener('cancel',e=>{
        if(isBusy())e.preventDefault();
    });

    form.onsubmit=e=>{

        e.preventDefault();

        if(isBusy()||save.disabled)return;

        const type=operation.value;

        const cmd={
            type,
            date:today,
            fund:fund.value
        };

        if(type==='rename_fund'){

            cmd.name=name.value.trim();

            if(!cmd.name){
                error.textContent='Nhập tên quỹ mới.';
                return;
            }

        }else if(type==='delete_fund'){

            if(!window.confirm(
                'Xóa loại quỹ "'+
                catalog[fund.value]+
                '"?'
            ))return;
        }

        execute(cmd);
    };

    updateFund();
    dlg.showModal();
}

function polishDialog(dlg,kind){

    dlg.classList.add('fin-budget-polished');

    dlg.style.padding='0';
    dlg.style.width='min(620px,94vw)';
    dlg.style.maxHeight='min(88dvh,850px)';
    dlg.style.borderRadius='20px';
    dlg.style.overflow='hidden';
    dlg.style.margin='auto';
    dlg.style.boxSizing='border-box';

    const form=dlg.querySelector('form');
    const heading=form.querySelector('h2');

    const footer=form.querySelector(
        '[data-close]'
    ).parentElement;

    const error=form.querySelector('[data-error]');

    const header=document.createElement('header');

    header.className='budget-modal-header';

    header.append(heading);

    const subtitle=document.createElement('p');

    subtitle.textContent=
        kind==='new'
        ?'Tạo danh mục quỹ sử dụng lâu dài.'
        :kind==='copy'
        ?'Chuẩn bị ngân sách cho tháng tiếp theo.'
        :'Điều chỉnh ngân sách và nội dung từng quỹ.';

    header.append(subtitle);

    const body=document.createElement('div');

    body.className='budget-modal-body';

    for(const child of [...form.children]){

        if(child===footer||child===error)
            continue;

        body.append(child);
    }

    footer.className='budget-modal-footer';

    const cancel=footer.querySelector('[data-close]');

    const save=footer.querySelector(
        'button[type="submit"]'
    );

    cancel.classList.add('budget-cancel');

    save.classList.add('budget-save');

    save.textContent=
        kind==='copy'
        ?'Sao chép kế hoạch'
        :kind==='new'
        ?'Thêm quỹ'
        :'Lưu kế hoạch';

    form.replaceChildren(
        header,
        body,
        error,
        footer
    );

    const style=document.createElement('style');

    style.textContent=`
        .fin-budget-polished {
            box-shadow:0 20px 80px #0005;
        }

        .fin-budget-polished form {
            display:flex;
            flex-direction:column;
            margin:0;
            gap:0;
            max-height:min(87dvh,840px);
            overflow:hidden;
            min-height:0;
        }

        .budget-modal-header {
            padding:24px 24px 18px;
            flex:none;
            border-bottom:1px solid
                color-mix(in srgb,currentColor 12%,transparent);
        }

        .budget-modal-header h2 {
            font-size:23px;
            margin:0 0 7px;
            font-weight:650;
        }

        .budget-modal-header p {
            font-size:13px;
            opacity:.65;
            margin:0;
            line-height:1.5;
        }

        .budget-modal-body {
            padding:20px 24px;
            overflow-y:auto;
            overflow-x:hidden;
            overscroll-behavior:contain;
            min-height:0;
            flex:1 1 auto;
            scrollbar-width:thin;
        }

        .fin-budget-polished [data-plan] {
            display:grid;
            gap:12px !important;
            min-width:0;
            border:none !important;
            border-radius:15px !important;
            padding:18px !important;
            margin:0 0 14px !important;

            background:
                color-mix(
                    in srgb,
                    currentColor 5%,
                    transparent
                );
        }

        .fin-budget-polished [data-plan] h3 {
            font-size:15px;
            font-weight:650;
            margin:0 0 2px;
        }

        .fin-budget-polished label {
            display:grid;
            gap:7px;
            font-size:13px;
            font-weight:500;
        }

        .fin-budget-polished input,
        .fin-budget-polished textarea {
            width:100%;
            min-width:0;
            box-sizing:border-box;
            padding:12px 14px !important;
            border-radius:11px !important;

            border:1px solid
                color-mix(
                    in srgb,
                    currentColor 15%,
                    transparent
                ) !important;

            background:transparent;
            color:inherit;
            font:inherit;
            outline:none;
            transition:border-color .15s,
                box-shadow .15s;
        }

        .fin-budget-polished input:focus,
        .fin-budget-polished textarea:focus {
            border-color:#52a68a !important;
            box-shadow:0 0 0 3px #52a68a22;
        }

        .fin-budget-polished textarea {
            min-height:82px;
            resize:vertical;
            line-height:1.6;
        }

        .fin-budget-polished [data-error] {
            margin:0;
            padding:0 24px;
            font-size:13px;
            flex:none;
        }

        .fin-budget-polished [data-error]:empty {
            display:none;
        }

        .budget-modal-footer {
            flex:none;
            display:flex;
            justify-content:flex-end;
            gap:10px !important;
            padding:16px 24px;

            border-top:1px solid
                color-mix(
                    in srgb,
                    currentColor 12%,
                    transparent
                );
        }

        .budget-modal-footer button {
            min-height:44px;
            padding:10px 20px !important;
            border-radius:12px !important;
            font-size:14px;
            font-weight:600;
            cursor:pointer;
            transition:filter .15s,transform .15s;
        }

        .budget-modal-footer button:hover {
            filter:brightness(1.12);
        }

        .budget-modal-footer button:active {
            transform:translateY(1px);
        }

        .budget-modal-footer button:disabled {
            opacity:.5;
            cursor:not-allowed;
        }

        .budget-cancel {
            color:inherit !important;
            border:none !important;

            background:
                color-mix(
                    in srgb,
                    currentColor 10%,
                    transparent
                ) !important;
        }

        .budget-save {
            color:#fff !important;
            background:#2f8066 !important;
            border:1px solid #2f8066 !important;
        }

        @media(max-width:480px){

            .budget-modal-header {
                padding:18px 16px 14px;
            }

            .budget-modal-body {
                padding:14px 16px;
            }

            .budget-modal-footer {
                padding:12px 16px;
            }

            .budget-modal-footer button {
                flex:1;
            }

            .fin-budget-polished [data-plan] {
                padding:14px !important;
            }
        }
    `;

    dlg.append(style);
}

function nextMonth(m){
    const [y,n]=m.split('-').map(Number);

    return `${n===12?y+1:y}-${String(
        n===12?1:n+1
    ).padStart(2,'0')}`;
}
export function renderBudget({
    s,member,holder,month,uid,expanded,
    esc,money,fundCatalog,available,outstanding,
    button,sum
}){
    const funds=Object.entries(activeFundCatalog(s));

    const planned=funds.filter(([f])=>{
                const b=s.buckets[month+'_'+f];
                return b&&!b.provisional;
            });

    const dest=nextMonth(month);

    const remaining=planned.filter(
        ([f])=>(
                !s.buckets[dest+'_'+f]||
                s.buckets[dest+'_'+f].provisional===true
            )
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
         ${action('Quản lý quỹ','manage')}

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
        const funding=fundingDetails(s,k);

        const hasPlan=!!b&&!b.provisional;

        const need=funding.remaining??0;

        const expected=need;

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

        let buttons='';

        if(hasPlan&&member&&s.custodian){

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

                        ${esc(hasPlan ?'Mục tiêu '+money(b.target)+
                             ' · Đã góp '+money(paid)+
                             ' · Còn góp '+money(need)
                            :'Chưa lập kế hoạch'
                        )}

                    </small>

                    ${b?.note?`
                        <small style="display:block;
                            margin:4px 0 0 18px;
                            white-space:pre-line;
                            overflow-wrap:anywhere">${esc(b.note)}</small>
                    `:''}

                </summary>

                <div style="margin:10px 0 0 18px;
                    padding-left:14px;
                    border-left:2px solid
                    var(--border-default)">

                    ${b?
                        line(
                'Mỗi người cần góp thêm (chia đều)',
                hasPlan?split:'Chưa lập kế hoạch'
            )+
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
                        line(
                'Tiền nhận từ kỳ trước',
                money(funding.incoming)
            )+
            line(
                'Số dư nhập đầu kỳ',
                money(funding.opening)
            )+
            (
                funding.unclassified
                ?line(
                    'Dư cũ chưa phân loại',
                    money(funding.unclassified)
                )
                :''
            )+
            line(
                'Đã chuyển sang kỳ sau',
                money(funding.outgoing)
            )+
            line(
                'Còn cần góp',
                hasPlan?money(need):'Chưa lập kế hoạch'
            )+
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
export function mountBudget({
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
    const catalog=activeFundCatalog(s);
    const dest=nextMonth(month);

    for(const b of el.querySelectorAll(
        '[data-budget-action]'
    )){
        b.onclick=()=>{

            if(isBusy()||op)return;

            const kind=b.dataset.budgetAction;

        if(kind==='manage'){

            manageFunds({
                el,state,today,
                execute,isBusy,
                esc,fundCatalog
            });

            return;
        }
            const fid=b.dataset.fund;

            const fields=(f,name)=>{

                const v=s.buckets[month+'_'+f];

                return `
                    <section data-plan="${esc(f)}"
                        style="display:grid;gap:8px;
                        margin:0 0 12px;padding:12px;
                        border:1px solid var(--border-default);
                        border-radius:8px">

                        <h3>${esc(name)}</h3>

                        <label>
                            Mục tiêu (VND)
                            <input name="amount"
                                type="number"
                                min="0" step="1"
                                placeholder="Bỏ trống nếu chưa lập"
                                value="${esc(v?.provisional?'':(v?.target??''))}">
                        </label>

                        <label>
                            Ghi chú
                            <textarea name="note"
                                maxlength="500"
                                rows="2">${esc(v?.note??'')}</textarea>
                        </label>

                    </section>`;
            };

            const copy=Object.entries(s.buckets).filter(
                ([,v])=>v.period===month&&
                Object.hasOwn(catalog,v.fund)&&
                    !v.provisional&&(
                !s.buckets[dest+'_'+v.fund]||
                s.buckets[dest+'_'+v.fund].provisional===true
            )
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
            polishDialog(dlg,kind);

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
                                if((old&&!old.provisional)||note)
                                    throw Error('Nhập mục tiêu hợp lệ');
                                continue;
                            }

                            const amount=Number(raw);

                            if(
                                !Number.isSafeInteger(amount)||
                                amount<0
                            )throw Error('Mục tiêu không hợp lệ');

                            if(
                                !old||old.provisional||old.target!==amount||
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
