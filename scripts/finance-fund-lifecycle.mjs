import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

const apply=process.argv.includes('--apply');

const ledger='web/src/lib/finance-ledger.js';
const model='web/src/lib/finance-r05-model.js';
const ui='web/src/pages/finance-budget.js';
const testFile='web/test/fund-lifecycle.test.mjs';

const edits=new Map();

const read=p=>fs.readFileSync(p,'utf8')
    .replace(/^\uFEFF/,'');

function check(v,m){
    if(!v)throw Error(m);
}

function once(s,re,replacement){

    const matches=[...s.matchAll(
        new RegExp(
            re.source,
            re.flags.replace('g','')+'g'
        )
    )];

    check(
        matches.length===1,
        'Source mismatch: '+re+
        ' ('+matches.length+')'
    );

    return s.replace(re,()=>replacement);
}

function patch(p,fn){
    edits.set(p,fn(read(p)));
}

// ====================================================
// 1. FUND CATALOG
// ====================================================

patch(ledger,s=>{

    check(
        !s.includes('export const activeFundCatalog'),
        'Fund lifecycle already installed'
    );

    s=once(
        s,
        /export const fundCatalog\s*=\s*s\s*=>\s*\(\{[\s\S]*?\}\s*\)\s*;/,
        `export const fundCatalog=s=>
    Object.fromEntries(
        Object.entries({
            ...FUNDS,
            ...(s?.fundTypes??{})
        }).filter(([id])=>
            !Object.hasOwn(
                s?.deletedFunds??{},
                id
            )
        )
    );

export const isArchivedFund=(s,id)=>
    Object.hasOwn(
        s?.archivedFunds??{},
        id
    );

export const activeFundCatalog=s=>
    Object.fromEntries(
        Object.entries(fundCatalog(s))
            .filter(([id])=>
                !isArchivedFund(s,id)
            )
    );`
    );

    // -----------------------------------------------
    // Fund lifecycle operations
    // -----------------------------------------------

    s=once(
        s,
        /case 'plan':/,
        `case 'rename_fund':
         case 'archive_fund':
         case 'restore_fund':
         case 'delete_fund':{

            member();

            const fid=key(cmd.fund);
            const catalog=fundCatalog(s);

            ok(
                Object.hasOwn(catalog,fid),
                'Quỹ không tồn tại'
            );

            const oldName=catalog[fid];

            const archived=isArchivedFund(s,fid);

            const belongs=b=>
                typeof b==='string' &&
                b.slice(8)===fid &&
                /^\\d{4}-\\d{2}_/.test(b);

            const buckets=Object.entries(s.buckets)
                .filter(([k,v])=>
                    v.fund===fid||belongs(k)
                );

            const pendingContributions=
                Object.values(s.contributions)
                    .some(c=>
                        belongs(c.bucket)&&
                        c.status==='sent'
                    );

            const pendingClaims=
                Object.values(s.claims)
                    .some(c=>
                        belongs(c.bucket)&&
                        ['pending','approved','sent']
                            .includes(c.status)
                    );

            s.fundTypes??={};
            s.archivedFunds??={};
            s.deletedFunds??={};

            if(cmd.type==='rename_fund'){

                const name=text(cmd.name,80)
                    .normalize('NFC');

                ok(
                    !Object.entries(catalog)
                        .some(([k,v])=>
                            k!==fid&&
                            v.normalize('NFC')
                                .toLowerCase()===
                            name.toLowerCase()
                        ),
                    'Tên quỹ đã tồn tại'
                );

                s.fundTypes[fid]=name;

                journal('rename_fund',0,{
                    fund:fid,
                    oldName,
                    name
                });

            }else if(cmd.type==='archive_fund'){

                ok(!archived,'Quỹ đã lưu trữ');

                ok(
                    buckets.every(([,b])=>b.cash===0)&&
                    !pendingContributions&&
                    !pendingClaims,
                    'Cần xử lý hết số dư và công nợ trước khi lưu trữ'
                );

                s.archivedFunds[fid]=day;

                journal('archive_fund',0,{
                    fund:fid,
                    name:oldName
                });

            }else if(cmd.type==='restore_fund'){

                ok(
                    archived,
                    'Quỹ chưa được lưu trữ'
                );

                delete s.archivedFunds[fid];

                journal('restore_fund',0,{
                    fund:fid,
                    name:oldName
                });

            }else{

                const hasHistory=
                    buckets.length>0||

                    s.events.some(e=>
                        belongs(e.bucket)||
                        belongs(e.to)
                    )||

                    Object.values(s.contributions)
                        .some(c=>belongs(c.bucket))||

                    Object.values(s.claims)
                        .some(c=>belongs(c.bucket));

                ok(
                    !hasHistory,
                    'Quỹ đã có kế hoạch hoặc lịch sử. Hãy lưu trữ thay vì xóa.'
                );

                delete s.fundTypes[fid];
                delete s.archivedFunds[fid];

                // Tombstone:
                // prevent default funds from reappearing.

                s.deletedFunds[fid]=day;

                journal('delete_fund',0,{
                    fund:fid,
                    name:oldName
                });
            }

            break;
        }
        case 'plan':`
    );

    // Reject new plans for archived funds.

    s=once(
        s,
        /case 'plan':\s*\{\s*member\(\);/,
        `case 'plan':{
            member();

            ok(
                Object.hasOwn(
                    activeFundCatalog(s),
                    cmd.fund
                ),
                'Quỹ đã lưu trữ hoặc không tồn tại'
            );`
    );

    // Block new transactions into archived funds.
    // Historic reversal and claim settlement remain
    // available through their existing commands.

    s=once(
        s,
        /const bucket=\(\)=>\{member\(\);/,
        `const bucket=()=>{
            member();

            ok(
                Object.hasOwn(
                    activeFundCatalog(s),
                    cmd.fund
                ),
                'Khôi phục quỹ trước khi tiếp tục giao dịch'
            );`
    );

    return s;
});

// ====================================================
// 2. GATEWAY MODEL
// ====================================================

patch(model,s=>{

    s=once(
        s,
        /from ['"]\.\/finance-ledger\.js['"];/,
        `from './finance-ledger.js';
import {
    activeFundCatalog,
    isArchivedFund
} from './finance-ledger.js';`
    );

    // Commands are still checked by the existing
    // authorization and Firestore transaction.

    s=once(
        s,
        /const kinds\s*=\s*new Set\(\[/,
        `const kinds=new Set([
            'rename_fund',
            'archive_fund',
            'restore_fund',
            'delete_fund',`
    );

    // Copy only active funds.
    // Existing destination plans are preserved.

    s=once(
        s,
        /v\.period===cmd\.period\s*&&/,
        `v.period===cmd.period&&
                        Object.hasOwn(
                            activeFundCatalog(s0),
                            v.fund
                        )&&`
    );

    // Opening balance is not allowed on archived funds.

    s=once(
        s,
        /if\(cmd\.type==='opening_shared'\)\s*\{/,
        `if(cmd.type==='opening_shared'){

            fail(
                !isArchivedFund(s,cmd.fund),
                'Khôi phục quỹ trước khi nhập số dư'
            );`
    );

    return s;
});

// ====================================================
// 3. FUND MANAGEMENT DIALOG
// ====================================================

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

// ====================================================
// 4. CONNECT FUND MANAGEMENT TO EXISTING BUDGET UI
// ====================================================

patch(ui,s=>{

    check(
        s.includes('function polishDialog('),
        'Canonical popup patch required'
    );

    check(
        !s.includes('function manageFunds('),
        'Management dialog already exists'
    );

    s=
        "import {activeFundCatalog} from '../lib/finance-ledger.js';\n\n"+
        manageFunds.toString()+
        '\n\n'+s;

    // Hide archived funds from monthly planning.

    s=once(
        s,
        /const funds=Object\.entries\(fundCatalog\(s\)\);/,
        'const funds=Object.entries(activeFundCatalog(s));'
    );

    s=once(
        s,
        /const catalog=fundCatalog\(s\);(?=\s*const dest=nextMonth)/,
        'const catalog=activeFundCatalog(s);'
    );

    // New toolbar action.

    s=once(
        s,
        /\$\{action\('\+ Thêm loại quỹ','new'\)\}/,
        `\${action('+ Thêm loại quỹ','new')}
         \${action('Quản lý quỹ','manage')}`
    );

    // Open management dialog independently.

    s=once(
        s,
        /const kind=b\.dataset\.budgetAction;/,
        `const kind=b.dataset.budgetAction;

        if(kind==='manage'){

            manageFunds({
                el,state,today,
                execute,isBusy,
                esc,fundCatalog
            });

            return;
        }`
    );

    // Preview only active funds when copying.

    s=once(
        s,
        /v\.period===month\s*&&/,
        `v.period===month&&
                Object.hasOwn(catalog,v.fund)&&`
    );

    return s;
});

// ====================================================
// 5. REGRESSION TESTS
// ====================================================

check(
    !fs.existsSync(testFile),
    'Lifecycle test already exists'
);

edits.set(testFile,`
import test from 'node:test';
import assert from 'node:assert/strict';

import {
    emptyPrivate,
    emptyShared,
    fundCatalog,
    activeFundCatalog
} from '../src/lib/finance-ledger.js';

import {
    transitionR05
} from '../src/lib/finance-r05-model.js';

function setup(){

    const today='2026-12-11';

    const policy={
        members:['A','B'],
        custodian:'B',
        categories:{
            income:[],
            expense:[]
        },
        today
    };

    let p={
        A:emptyPrivate('A'),
        B:emptyPrivate('B')
    };

    let s=emptyShared();

    let i=0;

    const go=(actor,type,input={})=>{

        const r=transitionR05(
            p[actor],
            s,
            actor,
            {
                id:'test'+(++i),
                date:today,
                type,
                ...input
            },
            policy
        );

        p[actor]=r.privateState;

        s=JSON.parse(
            JSON.stringify(r.sharedState)
        );

        return s;
    };

    go('A','join');
    go('B','join');

    return {
        go,
        get state(){return s;}
    };
}

test('rename preserves ID, plan and notes',()=>{

    const t=setup();

    t.go('A','create_fund',{
        name:'Mua vàng'
    });

    const id=Object.keys(t.state.fundTypes)[0];

    t.go('A','plan',{
        fund:id,
        period:'2026-12',
        amount:5000000,
        note:'Tích lũy'
    });

    const old=structuredClone(
        t.state.buckets['2026-12_'+id]
    );

    t.go('B','rename_fund',{
        fund:id,
        name:'Tích lũy vàng'
    });

    assert.equal(
        fundCatalog(t.state)[id],
        'Tích lũy vàng'
    );

    assert.deepEqual(
        t.state.buckets['2026-12_'+id],
        old
    );

    assert.throws(
        ()=>t.go('A','rename_fund',{
            fund:id,
            name:'Dating'
        }),
        /đã tồn tại/
    );
});

test('copy is additive and preserves destination',()=>{

    const t=setup();

    t.go('A','plan',{
        fund:'home',
        period:'2026-12',
        amount:5000000
    });

    t.go('A','copy_plans',{
        period:'2026-12',
        toPeriod:'2027-01'
    });

    t.go('A','plan',{
        fund:'home',
        period:'2027-01',
        amount:6000000
    });

    t.go('A','create_fund',{
        name:'Mua vàng'
    });

    const id=Object.keys(t.state.fundTypes)[0];

    t.go('A','plan',{
        fund:id,
        period:'2026-12',
        amount:3000000,
        note:'Vàng'
    });

    t.go('B','copy_plans',{
        period:'2026-12',
        toPeriod:'2027-01'
    });

    assert.equal(
        t.state.buckets['2027-01_home'].target,
        6000000
    );

    const b=t.state.buckets['2027-01_'+id];

    assert.equal(b.target,3000000);
    assert.equal(b.cash,0);
    assert.equal(b.note,'Vàng');
    assert.deepEqual(b.paid,{});
});

test('archive retains history and excludes future copy',()=>{

    const t=setup();

    t.go('A','plan',{
        fund:'food',
        period:'2026-12',
        amount:3000000
    });

    assert.throws(
        ()=>t.go('A','delete_fund',{
            fund:'food'
        }),
        /lưu trữ/
    );

    t.go('A','archive_fund',{
        fund:'food'
    });

    assert.ok(
        Object.hasOwn(
            fundCatalog(t.state),
            'food'
        )
    );

    assert.ok(
        !Object.hasOwn(
            activeFundCatalog(t.state),
            'food'
        )
    );

    t.go('A','copy_plans',{
        period:'2026-12',
        toPeriod:'2027-01'
    });

    assert.ok(
        !t.state.buckets['2027-01_food']
    );

    assert.ok(
        t.state.buckets['2026-12_food']
    );

    assert.throws(
        ()=>t.go('A','plan',{
            fund:'food',
            period:'2027-01',
            amount:100000
        }),
        /lưu trữ/
    );

    t.go('B','restore_fund',{
        fund:'food'
    });

    assert.ok(
        Object.hasOwn(
            activeFundCatalog(t.state),
            'food'
        )
    );
});

test('archive blocks remaining cash',()=>{

    const t=setup();

    t.go('B','account',{
        name:'Ngân hàng',
        kind:'bank',
        amount:1000000
    });

    // In this fixture:
    // join A=test1, join B=test2, account=test3

    t.go('B','custody',{
        account:'test3'
    });

    t.go('B','plan',{
        fund:'food',
        period:'2026-12',
        amount:500000
    });

    t.go('B','contribute',{
        fund:'food',
        period:'2026-12',
        account:'test3',
        amount:100000
    });

    assert.throws(
        ()=>t.go('B','archive_fund',{
            fund:'food'
        }),
        /số dư/
    );

    assert.equal(
        t.state.buckets['2026-12_food'].cash,
        100000
    );
});

test('delete unused custom and default funds',()=>{

    const t=setup();

    t.go('A','create_fund',{
        name:'Du lịch'
    });

    const id=Object.keys(t.state.fundTypes)[0];

    t.go('A','delete_fund',{
        fund:id
    });

    t.go('B','delete_fund',{
        fund:'health'
    });

    assert.ok(
        !Object.hasOwn(
            fundCatalog(t.state),
            id
        )
    );

    assert.ok(
        !Object.hasOwn(
            fundCatalog(t.state),
            'health'
        )
    );

    assert.ok(
        !Object.hasOwn(
            activeFundCatalog(t.state),
            'health'
        )
    );
});
`);

// ====================================================
// 6. VALIDATE SOURCE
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

    check(
        r.status===0,
        p+'\n'+r.stderr
    );

    console.log('PATCH',p);
}

if(!apply){

    console.log(
        'DRY RUN OK - no source or Firebase writes'
    );

    process.exit(0);
}

// ====================================================
// 7. BACKUP, APPLY AND AUTOMATIC ROLLBACK
// ====================================================

const backup=path.join(
    '.local',
    'fund-lifecycle-'+Date.now()
);

for(const p of edits.keys()){

    if(fs.existsSync(p)){

        const dst=path.join(backup,p);

        fs.mkdirSync(
            path.dirname(dst),
            {recursive:true}
        );

        fs.copyFileSync(p,dst);
    }
}

try{

    for(const [p,s] of edits){

        fs.mkdirSync(
            path.dirname(p),
            {recursive:true}
        );

        fs.writeFileSync(p,s,'utf8');
    }

    const r=spawnSync(
        process.execPath,
        ['--test'],
        {stdio:'inherit'}
    );

    check(
        r.status===0,
        'Regression tests failed'
    );

}catch(e){

    for(const p of edits.keys()){

        const dst=path.join(backup,p);

        if(fs.existsSync(dst))
            fs.copyFileSync(dst,p);

        else if(fs.existsSync(p))
            fs.unlinkSync(p);
    }

    console.error('ROLLBACK COMPLETE');

    throw e;
}

console.log('PATCH OK');
console.log('Backup:',backup);
console.log('No Firebase writes performed');

