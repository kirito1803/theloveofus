import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

const apply=process.argv.includes('--apply');
const edits=new Map();

const ledger='web/src/lib/finance-ledger.js';
const model='web/src/lib/finance-r05-model.js';
const ui='web/src/pages/finance-budget.js';
const tests='web/test/fund-lifecycle.test.mjs';

function check(v,m){
    if(!v)throw Error(m);
}

function once(s,re,v){

    const n=[...s.matchAll(
        new RegExp(
            re.source,
            re.flags.replace('g','')+'g'
        )
    )].length;

    check(
        n===1,
        'Source mismatch: '+re+' ('+n+')'
    );

    return s.replace(re,()=>v);
}

function patch(p,fn){
    edits.set(
        p,
        fn(fs.readFileSync(p,'utf8')
            .replace(/^\uFEFF/,''))
    );
}

// ====================================================
// LEDGER: AUTO ROLLOVER AFTER TARGET REDUCTION
// ====================================================

patch(ledger,s=>{

    check(
        !s.includes('export function fundingDetails'),
        'Rollover update already installed'
    );

    s=once(
        s,
        /export function sharedTotals/,
        `export function fundingDetails(s,b){

    const v=s.buckets[b];

    const events=s.events??[];

    const sum=rows=>rows.reduce(
        (n,e)=>n+e.amount,0
    );

    const incoming=sum(events.filter(e=>
        e.type==='rollover'&&e.to===b
    ));

    const opening=sum(events.filter(e=>
        e.type==='opening_shared'&&e.bucket===b
    ));

    const outgoing=sum(events.filter(e=>
        e.type==='rollover'&&e.bucket===b
    ));

    const paid=Object.values(v?.paid??{})
        .reduce((n,x)=>n+x,0);

    const carry=v?.carry??0;

    return {
        incoming,
        opening,
        outgoing,
        paid,
        carry,

        unclassifiedCarry:
            Math.max(0,carry-incoming-opening),

        retainedFunding:
            paid+carry-outgoing
    };
}

export function nextBudgetPeriod(month){

    const [y,m]=month.split('-').map(Number);

    return (m===12?y+1:y)+'-'+
        String(m===12?1:m+1)
            .padStart(2,'0');
}

export function sharedTotals`
    );

    return once(
        s,
        /journal\('plan',target,\{bucket:b\}\);break;/,
        `journal('plan',target,{bucket:b});

        // Only a reduction of an existing plan
        // may trigger automatic rollover.

        if(
            prev &&
            !prev.provisional &&
            target<prev.target
        ){

            const funding=fundingDetails(s,b);

            const reduction=prev.target-target;

            const surplus=Math.max(
                0,
                funding.retainedFunding-target
            );

            const n=integer(Math.min(
                reduction,
                surplus,
                available(s,b)
            ));

            if(n>0){

                const nextPeriod=
                    nextBudgetPeriod(cmd.period);

                period(nextPeriod);

                const dest=bucketKey(
                    nextPeriod,
                    cmd.fund,
                    s
                );

                // A provisional bucket holds real cash
                // but is not a confirmed budget plan.

                if(!Object.hasOwn(s.buckets,dest)){

                    s.buckets[dest]={
                        period:nextPeriod,
                        fund:cmd.fund,
                        target:0,
                        note:'',
                        cash:0,
                        paid:{},
                        carry:0,
                        provisional:true
                    };
                }

                const d=s.buckets[dest];

                s.buckets[b].cash=integer(
                    s.buckets[b].cash-n
                );

                d.cash=integer(d.cash+n);
                d.carry=integer(d.carry+n);

                const autoId=id+':auto_rollover';

                ok(
                    !s.events.some(e=>e.id===autoId),
                    'Auto rollover already recorded'
                );

                s.events.push({
                    id:autoId,
                    date:day,
                    type:'rollover',
                    amount:n,
                    actor,
                    bucket:b,
                    to:dest,
                    reason:'target_reduction',
                    ref:id
                });
            }
        }

        break;`
    );
});

// ====================================================
// COPY PLANS: INCLUDE PROVISIONAL BUCKETS
// ====================================================

patch(model,s=>{

    return once(
        s,
        /(?:!\s*Object\.hasOwn\(\s*s0\.buckets\s*,\s*target\s*\+\s*['"]_['"]\s*\+\s*v\.fund\s*\)|!\s*s0\.buckets\[\s*target\s*\+\s*['"]_['"]\s*\+\s*v\.fund\s*\])/,
        `!v.provisional&&(
            !Object.hasOwn(
                s0.buckets,
                target+'_'+v.fund
            )||
            s0.buckets[
                target+'_'+v.fund
            ]?.provisional===true
        )`
    );
});

// ====================================================
// UI: EXPLICIT FUNDING BREAKDOWN
// ====================================================

patch(ui,s=>{

    s=
        "import {fundingDetails} from '../lib/finance-ledger.js';\n"+
        s;

    s=once(
        s,
        /const planned=funds\.filter\(\s*\(\[f\]\)=>s\.buckets\[month\+'\_'+f\]\s*\);/,
        `const planned=funds.filter(([f])=>{
            const b=s.buckets[month+'_'+f];
            return b&&!b.provisional;
        });`
    );

    s=once(
        s,
        /!\s*s\.buckets\[dest\+'\_'+f\]/,
        `(
            !s.buckets[dest+'_'+f]||
            s.buckets[dest+'_'+f]?.provisional
        )`
    );

    s=once(
        s,
        /const carry=b\?\.carry\?\?0;/,
        `const carry=b?.carry??0;

        const funding=fundingDetails(s,k);

        const hasPlan=!!b&&!b.provisional;`
    );

    s=once(
        s,
        /Math\.max\(0,b\.target-carry-paid\)/,
        `Math.max(
            0,
            b.target-funding.retainedFunding
        )`
    );

    s=once(
        s,
        /const expected=b\s*\?\s*Math\.max\(0,b\.target-carry\)\s*:\s*0;/,
        'const expected=hasPlan?need:0;'
    );

    s=once(
        s,
        /line\('Mỗi người dự kiến',split\)/,
        `line(
            'Mỗi người cần góp thêm (chia đều)',
            hasPlan?split:'Chưa lập kế hoạch'
        )`
    );

    s=once(
        s,
        /line\('Dư chuyển kỳ',money\(carry\)\)/,
        `line(
            'Tiền nhận từ kỳ trước',
            money(funding.incoming)
        )+
        line(
            'Số dư nhập đầu kỳ',
            money(funding.opening)
        )+
        (
            funding.unclassifiedCarry
            ?line(
                'Số dư đầu kỳ chưa phân loại',
                money(funding.unclassifiedCarry)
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
        )`
    );

    s=once(
        s,
        /\$\{esc\(b\s*\?'Mục tiêu /,
        `\${esc(hasPlan
            ?'Mục tiêu `
    );

    s=once(
        s,
        /v\?\.target\?\?''/,
        `v?.provisional?'':(v?.target??'')`
    );

    s=once(
        s,
        /!s\.buckets\[dest\+'\_'+v\.fund\]/,
        `!v.provisional&&(
            !s.buckets[dest+'_'+v.fund]||
            s.buckets[dest+'_'+v.fund]?.provisional
        )`
    );

    return once(
        s,
        /if\(old\|\|note\)/,
        "if((old&&!old.provisional)||note)"
    );
});

// ====================================================
// REGRESSION TEST
// ====================================================

if(fs.existsSync(tests)){

    patch(tests,s=>s+`

test('target reduction rolls surplus to next period',()=>{

    const t=setup();

    t.go('B','account',{
        name:'Bank',
        kind:'bank',
        amount:10000000
    });

    t.go('B','custody',{
        account:'test3'
    });

    t.go('A','plan',{
        fund:'food',
        period:'2026-12',
        amount:5000000
    });

    t.go('B','contribute',{
        fund:'food',
        period:'2026-12',
        account:'test3',
        amount:5000000
    });

    t.go('A','plan',{
        fund:'food',
        period:'2026-12',
        amount:3000000
    });

    let a=t.state.buckets['2026-12_food'];
    let b=t.state.buckets['2027-01_food'];

    assert.equal(a.target,3000000);
    assert.equal(a.cash,3000000);

    assert.equal(b.cash,2000000);
    assert.equal(b.carry,2000000);
    assert.equal(b.provisional,true);

    assert.equal(a.cash+b.cash,5000000);
    assert.equal(a.paid.B,5000000);

    // Saving the same target must not move money again.

    t.go('A','plan',{
        fund:'food',
        period:'2026-12',
        amount:3000000
    });

    assert.equal(
        t.state.buckets['2027-01_food'].cash,
        2000000
    );

    // Copy fills the provisional plan without
    // overwriting its balance.

    t.go('A','copy_plans',{
        period:'2026-12',
        toPeriod:'2027-01'
    });

    b=t.state.buckets['2027-01_food'];

    assert.equal(b.target,3000000);
    assert.equal(b.cash,2000000);
    assert.equal(b.carry,2000000);
    assert.ok(!b.provisional);
});

test('rollover preserves committed shared money',()=>{

    const t=setup();

    t.go('B','account',{
        name:'Bank',
        kind:'bank',
        amount:10000000
    });

    t.go('B','custody',{
        account:'test3'
    });

    t.go('A','plan',{
        fund:'food',
        period:'2026-12',
        amount:5000000
    });

    t.go('B','contribute',{
        fund:'food',
        period:'2026-12',
        account:'test3',
        amount:5000000
    });

    t.go('B','shared_expense',{
        fund:'food',
        period:'2026-12',
        amount:4500000
    });

    t.go('A','plan',{
        fund:'food',
        period:'2026-12',
        amount:1000000
    });

    assert.equal(
        t.state.buckets['2026-12_food'].cash,
        0
    );

    assert.equal(
        t.state.buckets['2027-01_food'].cash,
        500000
    );
});

`);
}

// ====================================================
// VALIDATION AND ROLLBACK
// ====================================================

for(const [p,s] of edits){

    const r=spawnSync(
        process.execPath,
        ['--input-type=module','--check'],
        {input:s,encoding:'utf8'}
    );

    check(r.status===0,p+'\n'+r.stderr);

    console.log('PATCH',p);
}

if(!apply){
    console.log('DRY RUN OK');
    process.exit(0);
}

const backup=path.join(
    '.local',
    'auto-rollover-'+Date.now()
);

for(const p of edits.keys()){

    const dst=path.join(backup,p);

    fs.mkdirSync(
        path.dirname(dst),
        {recursive:true}
    );

    fs.copyFileSync(p,dst);
}

try{

    for(const [p,s] of edits)
        fs.writeFileSync(p,s,'utf8');

    const r=spawnSync(
        process.execPath,
        ['--test'],
        {stdio:'inherit'}
    );

    check(r.status===0,'Tests failed');

}catch(e){

    for(const p of edits.keys()){
        fs.copyFileSync(
            path.join(backup,p),p
        );
    }

    console.error('ROLLBACK COMPLETE');
    throw e;
}

console.log('AUTO ROLLOVER PATCH OK');
console.log('Backup:',backup);

