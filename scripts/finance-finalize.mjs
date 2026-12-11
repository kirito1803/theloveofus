import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

const mode=process.argv[2]??'--dry-run';

const L='web/src/lib/finance-ledger.js';
const M='web/src/lib/finance-r05-model.js';
const B='web/src/pages/finance-budget.js';
const U='web/src/pages/finance.js';
const T='web/test/fund-lifecycle.test.mjs';
const A='web/src/data/finance-r05.js';
const G='scripts/finance-r05-server.mjs';

const project='theloveofus-6b8e1';
const region='asia-southeast1';

const endpoint=
    `https://${region}-${project}.cloudfunctions.net/financeApi/finance/`;

const stage='.local/finance-cloud-final/functions';

const deployConfig='firebase.finance.final.json';

const read=p=>fs.readFileSync(p,'utf8')
    .replace(/^\uFEFF/,'');

const json=p=>JSON.parse(read(p));

function check(ok,msg){
    if(!ok)throw Error(msg);
}

function edit(s,re,repl){

    const n=[...s.matchAll(
        new RegExp(
            re.source,
            re.flags.replace('g','')+'g'
        )
    )].length;

    check(
        n===1,
        `Expected 1 match, found ${n}: ${re}`
    );

    return s.replace(re,()=>repl);
}

function syntax(p,s){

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
}

function write(p,s){

    fs.mkdirSync(
        path.dirname(p),
        {recursive:true}
    );

    fs.writeFileSync(p,s,'utf8');
}

// ====================================================
// 1. FINANCE BUSINESS LOGIC
// ====================================================

function update(){

    const edits=new Map();

    const patch=(p,fn)=>
        edits.set(p,fn(read(p)));

    // -----------------------------------------------
    // LEDGER
    // -----------------------------------------------

    patch(L,s=>{

        check(
            !s.includes('export function fundingDetails'),
            'Already updated'
        );

        s=edit(
            s,
            /export function sharedTotals/,
            `export function fundingDetails(s,k){

    const b=s.buckets[k];

    const ev=s.events??[];

    const sum=rows=>
        rows.reduce((n,e)=>n+e.amount,0);

    const incoming=sum(ev.filter(e=>
        e.type==='rollover'&&e.to===k
    ));

    const opening=sum(ev.filter(e=>
        e.type==='opening_shared'&&e.bucket===k
    ));

    const outgoing=sum(ev.filter(e=>
        e.type==='rollover'&&e.bucket===k
    ));

    const paid=Object.values(b?.paid??{})
        .reduce((n,v)=>n+v,0);

    const carry=b?.carry??0;

    const retained=paid+carry-outgoing;

    return {
        incoming,
        opening,
        outgoing,
        paid,
        carry,
        retained,

        unclassified:Math.max(
            0,carry-incoming-opening
        ),

        remaining:b&&!b.provisional
            ?Math.max(0,b.target-retained)
            :null
    };
}

export function sharedTotals`
        );

        s=edit(
            s,
            /journal\('plan',target,\{bucket:b\}\);break;/,
            `journal('plan',target,{bucket:b});

    if(prev&&!prev.provisional&&target<prev.target){

        const f=fundingDetails(s,b);

        const n=integer(Math.max(
            0,
            Math.min(
                prev.target-target,
                f.retained-target,
                available(s,b)
            )
        ));

        if(n>0){

            const [y,m]=cmd.period.split('-').map(Number);

            const nextPeriod=
                (m===12?y+1:y)+'-'+
                String(m===12?1:m+1).padStart(2,'0');

            const dest=bucketKey(
                nextPeriod,
                cmd.fund,
                s
            );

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

            const rid=id+'_auto';

            ok(
                !s.events.some(e=>e.id===rid),
                'Duplicate rollover ID'
            );

            s.events.push({
                id:rid,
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

        // A provisional bucket holds cash,
        // but does not yet authorize new spending.

        s=edit(
            s,
            /const b=bucketKey\(cmd\.period,cmd\.fund,s\);ok\(Object\.hasOwn\(s\.buckets,b\)/,
            `const b=bucketKey(cmd.period,cmd.fund,s);ok(Object.hasOwn(s.buckets,b)&&!s.buckets[b].provisional`
        );

        return s;
    });

    // -----------------------------------------------
    // COPY PLANS
    // -----------------------------------------------

    patch(M,s=>edit(
        s,
        /!Object\.hasOwn\(\s*s0\.buckets\s*,\s*target\s*\+\s*'_'\s*\+\s*v\.fund\s*\)/,
        `!v.provisional&&(
            !s0.buckets[target+'_'+v.fund]||
            s0.buckets[target+'_'+v.fund].provisional===true
        )`
    ));

    // -----------------------------------------------
    // BUDGET UI
    // -----------------------------------------------

    patch(B,s=>{

        s=edit(
            s,
            /import \{activeFundCatalog\}/,
            'import {activeFundCatalog,fundingDetails}'
        );

        s=edit(
            s,
            /const planned=funds\.filter\(\s*\(\[f\]\)=>s\.buckets\[month\+'_'\+f\]\s*\);/,
            `const planned=funds.filter(([f])=>{
                const b=s.buckets[month+'_'+f];
                return b&&!b.provisional;
            });`
        );

        s=edit(
            s,
            /!s\.buckets\[dest\+'_'\+f\]/,
            `(
                !s.buckets[dest+'_'+f]||
                s.buckets[dest+'_'+f].provisional===true
            )`
        );

        s=edit(
            s,
            /const carry=b\?\.carry\?\?0;\s*const need=b\s*\?Math\.max\(0,b\.target-carry-paid\)\s*:0;\s*const expected=b\s*\?Math\.max\(0,b\.target-carry\)\s*:0;/,
            `const funding=fundingDetails(s,k);

        const hasPlan=!!b&&!b.provisional;

        const need=funding.remaining??0;

        const expected=need;`
        );

        s=edit(
            s,
            /if\(b&&member&&s\.custodian\)/,
            'if(hasPlan&&member&&s.custodian)'
        );

        s=edit(
            s,
            /\$\{esc\(b\s*\?(?='[^\n]*\+money\(b\.target\))/,
            '${esc(hasPlan ?'
        );

        s=edit(
            s,
            /line\('[^'\n]*',split\)\+/,
            `line(
                'Mỗi người cần góp thêm (chia đều)',
                hasPlan?split:'Chưa lập kế hoạch'
            )+`
        );

        s=edit(
            s,
            /line\('[^'\n]*',money\(carry\)\)\+/,
            `line(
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
            )+`
        );

        s=edit(
            s,
            /v\?\.target\?\?''/,
            `v?.provisional?'':(v?.target??'')`
        );

        s=edit(
            s,
            /!s\.buckets\[dest\+'_'\+v\.fund\]/,
            `!v.provisional&&(
                !s.buckets[dest+'_'+v.fund]||
                s.buckets[dest+'_'+v.fund].provisional===true
            )`
        );

        s=edit(
            s,
            /if\(old\|\|note\)/,
            `if((old&&!old.provisional)||note)`
        );

        s=edit(
            s,
            /!old\|\|\s*old\.target!==amount/,
            `!old||old.provisional||old.target!==amount`
        );

        return s;
    });

    // -----------------------------------------------
    // SHARED FINANCE UI
    // -----------------------------------------------

    patch(U,s=>{

        s=edit(
            s,
            /import \{fundCatalog,available/,
            'import {fundCatalog,activeFundCatalog,fundingDetails,available'
        );

        s=edit(
            s,
            /Object\.entries\(fundCatalog\(state\.sharedState\)\)\.filter\(\s*\(\[f\]\)=>kind==='plan'\s*\|\|Object\.hasOwn\(s\.buckets,period\+'_'\+f\)/,
            `Object.entries(activeFundCatalog(s)).filter(
                ([f])=>kind==='plan'||
                    (
                        s.buckets[period+'_'+f]&&
                        !s.buckets[period+'_'+f].provisional
                    )`
        );

        s=edit(
            s,
            /const paid=sum\(Object\.values\(b\.paid\)\);/,
            `if(b.provisional){

                return row(
                    name,
                    'Đã nhận tiền từ kỳ trước. Chưa lập kế hoạch.',
                    money(available(s,k))
                );
            }

            const paid=sum(Object.values(b.paid));`
        );

        s=edit(
            s,
            /const planned=Math\.max\(0,b\.target-b\.carry\);/,
            `const funding=fundingDetails(s,k);
            const planned=funding.remaining??0;`
        );

        s=edit(
            s,
            /if\(member&&s\.custodian\)/,
            `if(
                member&&s.custodian&&
                !b.provisional&&
                Object.hasOwn(activeFundCatalog(s),f)
            )`
        );

        s=edit(
            s,
            /Math\.max\(0,b\.target-b\.carry-paid\)/,
            '(funding.remaining??0)'
        );

        s=edit(
            s,
            /Math\.max\(0,b\.target-b\.carry-sum\(Object\.values\(b\.paid\)\)\)/,
            `(fundingDetails(
                state.sharedState,
                period.value+'_'+fund.value
            ).remaining??0)`
        );

        return s;
    });

    // -----------------------------------------------
    // UPDATE OLD REGRESSION TEST
    // -----------------------------------------------

    patch(T,s=>{

        s=edit(
            s,
            /assert\.equal\(after\.cash,4000000\);\s*assert\.equal\(after\.cash,before\.cash\);/,
            `assert.equal(after.cash,3000000);

    const future=t.state.buckets['2027-01_food'];

    assert.equal(future.cash,1000000);
    assert.equal(future.carry,1000000);
    assert.equal(future.provisional,true);

    assert.equal(
        after.cash+future.cash,
        before.cash
    );

    t.go('A','copy_plans',{
        period:'2026-12',
        toPeriod:'2027-01'
    });

    assert.equal(
        t.state.buckets['2027-01_food'].target,
        3000000
    );

    assert.equal(
        t.state.buckets['2027-01_food'].cash,
        1000000
    );

    assert.ok(
        !t.state.buckets['2027-01_food'].provisional
    );`
        );

        return s+`

test('rollover protects approved claims and is not repeated',()=>{

    const t=setup();

    t.go('B','account',{
        name:'Bank',
        kind:'bank',
        amount:10000000
    });

    t.go('B','custody',{
        account:'test3'
    });

    t.go('A','account',{
        name:'Wallet',
        kind:'cash',
        amount:10000000
    });

    t.go('A','plan',{
        period:'2026-12',
        fund:'food',
        amount:5000000
    });

    t.go('B','contribute',{
        period:'2026-12',
        fund:'food',
        account:'test3',
        amount:5000000
    });

    t.go('B','shared_expense',{
        period:'2026-12',
        fund:'food',
        amount:2000000
    });

    t.go('A','shared_advance',{
        period:'2026-12',
        fund:'food',
        account:'test5',
        amount:1500000
    });

    t.go('B','plan',{
        period:'2026-12',
        fund:'food',
        amount:1000000
    });

    assert.equal(
        t.state.buckets['2026-12_food'].cash,
        1500000
    );

    assert.equal(
        t.state.buckets['2027-01_food'].cash,
        1500000
    );

    t.go('B','plan',{
        period:'2026-12',
        fund:'food',
        amount:1000000
    });

    assert.equal(
        t.state.buckets['2027-01_food'].cash,
        1500000
    );

    assert.equal(
        t.state.events.filter(
            e=>e.reason==='target_reduction'
        ).length,
        1
    );
});
`;
    });

    // -----------------------------------------------
    // VALIDATION
    // -----------------------------------------------

    for(const [p,s] of edits){

        syntax(p,s);

        console.log('MATCH',p);
    }

    if(mode!=='--apply'){

        console.log('DRY RUN OK');

        return;
    }

    const backup=path.join(
        '.local',
        'finance-final-'+Date.now()
    );

    for(const p of edits.keys())
        write(path.join(backup,p),read(p));

    try{

        for(const [p,s] of edits)
            write(p,s);

        const r=spawnSync(
            process.execPath,
            ['--test'],
            {stdio:'inherit'}
        );

        check(
            r.status===0,
            'Regression test failed'
        );

    }catch(e){

        for(const p of edits.keys())
            fs.copyFileSync(
                path.join(backup,p),p
            );

        console.error('ROLLBACK COMPLETE');

        throw e;
    }

    console.log('PATCH OK',backup);
}

// ====================================================
// 2. CLOUD FRONTEND ADAPTER
// ====================================================

function cloudAdapter(){

    let s=read(A);

    s=edit(
        s,
        /^\s*if\(!\['localhost','127\.0\.0\.1'\]\.includes\(location\.hostname\).*$/m,
        `if(client.mode==='emulator'&&(
            !['localhost','127.0.0.1'].includes(
                location.hostname
            )||
            location.port!==String(policy.web_port)
        ))throw Error('Emulator chỉ dùng trên localhost');`
    );

    s=edit(
        s,
        /const base=`http:\/\/127\.0\.0\.1:\$\{policy\.api_port\}\/finance\/`;/,
        `const base=client.mode==='cloud'
            ?${JSON.stringify(endpoint)}
            :\`http://127.0.0.1:\${policy.api_port}/finance/\`;`
    );

    return s.replaceAll(
        'API R05',
        'Finance API'
    );
}

// ====================================================
// 3. PREPARE FIREBASE CLOUD FUNCTIONS
// ====================================================

function prepareCloud(){

    check(
        read(L).includes('export function fundingDetails'),
        'Apply Finance patch first'
    );

    const guard=spawnSync(
        'git',
        [
            'check-ignore','-q',
            stage+'/index.mjs'
        ]
    );

    check(
        guard.status===0,
        'Cloud staging must be gitignored'
    );

    const roster=json(
        '.local/finance-r05.json'
    ).cloud;

    const {members,custodian}=roster??{};

    check(
        Array.isArray(members)&&
        members.length===2&&
        new Set(members).size===2&&
        members.every(
            x=>typeof x==='string'&&
                /^[A-Za-z0-9_-]{1,100}$/.test(x)
        )&&
        members.includes(custodian),
        'Invalid member configuration'
    );

    const policy=json(
        'config/app.config.json'
    ).finance.r05;

    const categories=json(
        'config/categories.json'
    );

    let s=read(G);

    check(
        !/finance_r05_(private|shared|commands)/.test(s),
        'Old database namespace detected'
    );

    for(const col of [
        'finance_private',
        'finance_shared',
        'finance_commands'
    ])check(
        s.includes(col),
        'Missing collection: '+col
    );

    // Remove local startup and credentials.
    // Use Firebase runtime identity (ADC).

    s=edit(
        s,
        /const args=process\.argv\.slice\(2\);[\s\S]*?(?=const app=initializeApp)/,
        `const emu=false;
        const projectId=${JSON.stringify(project)};
        const policy=${JSON.stringify(policy)};
        const categories=${JSON.stringify(categories)};
        const {members,custodian}=
            ${JSON.stringify({members,custodian})};
        `
    );

    s=edit(
        s,
        /initializeApp\(\{projectId,\.\.\.\(credential\?\{credential\}:\{\}\)\}\)/,
        'initializeApp({projectId})'
    );

    s=edit(
        s,
        /async function body\(req\)\{[^\n]*\}/,
        `async function body(req){

            const raw=req.rawBody;

            if(!Buffer.isBuffer(raw))
                throw new ApiError(
                    400,'Missing JSON body'
                );

            if(raw.length>policy.max_request_bytes)
                throw new ApiError(
                    413,'Request too large'
                );

            try{
                return JSON.parse(
                    raw.toString('utf8')
                );
            }catch{
                throw new ApiError(
                    400,'Invalid JSON'
                );
            }
        }`
    );

    const origins=[
        'http://localhost:'+policy.web_port,
        'http://127.0.0.1:'+policy.web_port,
        'https://'+project+'.web.app',
        'https://'+project+'.firebaseapp.com'
    ];

    s=edit(
        s,
        /const origins=new Set\([^\n]+\);/,
        'const origins=new Set('+
            JSON.stringify(origins)+');'
    );

    s=edit(
        s,
        /const server=http\.createServer\(async\(req,res\)=>\{/,
        `export const financeApi=onRequest({

            region:${JSON.stringify(region)},
            memory:'256MiB',
            timeoutSeconds:30,
            minInstances:0,
            maxInstances:2,
            concurrency:10,
            invoker:'public',
            cors:false

        },async(req,res)=>{`
    );

    s=s.replaceAll(
        "req.url==='/finance/",
        "req.path==='/finance/"
    );

    s=edit(
        s,
        /server\.requestTimeout=[\s\S]*$/,
        ''
    );

    s=
        "import {onRequest} from 'firebase-functions/v2/https';\n"+
        s;

    syntax('Cloud gateway',s);

    syntax('Cloud adapter',cloudAdapter());

    // Verify generated package has no local key loader.

    check(
        !s.includes('GOOGLE_APPLICATION_CREDENTIALS'),
        'Unexpected local credential loader'
    );

    write(
        stage+'/scripts/finance-server.mjs',
        s
    );

    for(const name of [
        'finance-ledger.js',
        'finance-r05-model.js',
        'date.js'
    ]){

        const p='web/src/lib/'+name;

        write(stage+'/'+p,read(p));
    }

    write(
        stage+'/index.mjs',
        "export {financeApi} from './scripts/finance-server.mjs';\n"
    );

    write(
        stage+'/package.json',
        JSON.stringify({
            name:'finance-cloud',
            private:true,
            type:'module',
            main:'index.mjs',
            engines:{node:'22'},
            dependencies:{
                'firebase-admin':'^13.0.0',
                'firebase-functions':'^6.0.0'
            }
        },null,2)
    );

    write(
        deployConfig,
        JSON.stringify({

            functions:{
                source:stage,
                runtime:'nodejs22'
            },

            hosting:{
                public:'web',
                ignore:[
                    'firebase.json',
                    '**/.*',
                    '**/node_modules/**'
                ]
            }

        },null,2)
    );

    console.log('CLOUD PACKAGE PREPARED');
    console.log('No Firebase writes');
    console.log('No billing changes');
    console.log('Endpoint:',endpoint);
}

// ====================================================
// 4. ACTIVATE CLOUD API
// ====================================================

async function activateCloud(){

    const origin='http://localhost:5173';

    const preflight=await fetch(
        endpoint+'execute',
        {
            method:'OPTIONS',
            headers:{
                Origin:origin,
                'Access-Control-Request-Method':'POST',
                'Access-Control-Request-Headers':
                    'authorization,content-type'
            }
        }
    );

    check(
        preflight.status===204&&
        preflight.headers.get(
            'access-control-allow-origin'
        )===origin,
        'Cloud API CORS validation failed'
    );

    const response=await fetch(
        endpoint+'snapshot',
        {headers:{Origin:origin}}
    );

    check(
        response.status===401&&
        response.headers.get(
            'access-control-allow-origin'
        )===origin,
        'Cloud API auth validation failed'
    );

    const next=cloudAdapter();

    syntax(A,next);

    const backup=
        '.local/finance-cloud-final/adapter-before.js';

    check(
        !fs.existsSync(backup),
        'Adapter backup already exists'
    );

    write(backup,read(A));

    write(A,next);

    console.log('CLOUD API ACTIVATED');

    console.log(
        'Run npm run dev and verify both users.'
    );
}

// ====================================================
// ENTRY POINT
// ====================================================

switch(mode){

    case '--dry-run':
    case '--apply':
        update();
        break;

    case '--prepare-cloud':
        prepareCloud();
        break;

    case '--activate-cloud':
        await activateCloud();
        break;

    default:
        throw Error(
            'Use --dry-run, --apply, --prepare-cloud or --activate-cloud'
        );
}

