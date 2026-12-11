import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

const apply = process.argv.includes('--apply');
const edits = new Map();

const read = p =>
    fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '');

function patch(p, fn) {
    edits.set(p, fn(read(p)));
}

function one(s, re, to) {
    const matches = [
        ...s.matchAll(
            new RegExp(
                re.source,
                re.flags.includes('g')
                    ? re.flags
                    : re.flags + 'g'
            )
        )
    ];

    if (matches.length !== 1) {
        throw Error(
            'Expected one match: ' + re +
            '; found ' + matches.length
        );
    }

    return s.replace(re, to);
}

// ====================================================
// 1. LEDGER: PERSISTENT FUND CATALOG
// ====================================================

patch('web/src/lib/finance-ledger.js', s => {

    s = one(
        s,
        /export const emptyPrivate\s*=/,
        `export const fundCatalog=s=>({
            ...FUNDS,
            ...(s?.fundTypes??{})
        });
export const emptyPrivate=`
    );

    s = one(
        s,
        /function bucketKey\(month,fund\)\{period\(month\);ok\(Object\.hasOwn\(FUNDS,fund\)/,
        'function bucketKey(month,fund,s){period(month);ok(Object.hasOwn(fundCatalog(s),fund)'
    );

    s = s.replaceAll(
        'bucketKey(cmd.period,cmd.fund)',
        'bucketKey(cmd.period,cmd.fund,s)'
    ).replaceAll(
        'bucketKey(cmd.toPeriod,cmd.fund)',
        'bucketKey(cmd.toPeriod,cmd.fund,s)'
    );

    return one(
        s,
        /case 'plan':/,
        `case 'create_fund':{
            member();

            const name=text(cmd.name,80).normalize('NFC');
            const fid=key('custom_'+id);
            const catalog=fundCatalog(s);

            ok(
                !Object.hasOwn(catalog,fid),
                'Quỹ đã tồn tại'
            );

            ok(
                Object.keys(catalog).length<100,
                'Đã đạt giới hạn 100 loại quỹ'
            );

            ok(
                !Object.values(catalog).some(v=>
                    v.normalize('NFC').toLowerCase()
                    ===name.toLowerCase()
                ),
                'Tên quỹ đã tồn tại'
            );

            s.fundTypes={
                ...(s.fundTypes??{}),
                [fid]:name
            };

            journal('create_fund',0,{
                fund:fid,
                name
            });

            break;
        }
        case 'plan':`
    );
});

// ====================================================
// 2. GATEWAY MODEL: AUTHORIZE FUND COMMAND
// ====================================================

patch('web/src/lib/finance-r05-model.js', s => {

    s = one(
        s,
        /const kinds\s*=\s*new Set\(\[/,
        "const kinds=new Set(['create_fund',"
    );

    return one(
        s,
        /bucketKey\(cmd\.period,cmd\.fund\)/,
        'bucketKey(cmd.period,cmd.fund,s)'
    );
});

// ====================================================
// 3. FRONTEND: DYNAMIC FUND CATALOG
// ====================================================

patch('web/src/pages/finance.js', s => {

    s = one(
        s,
        /\bimport\s*\{\s*FUNDS\s*,/,
        'import {fundCatalog,'
    );

    const n = (s.match(/\bFUNDS\b/g)||[]).length;

    if(n !== 6) {
        throw Error(
            'Unexpected FUNDS references: '+n
        );
    }

    s = s.replace(
        /\bFUNDS\b/g,
        'fundCatalog(state.sharedState)'
    );

    s = s.replace(
        /e\.bucket\.endsWith\('_'\+f\)/g,
        's.buckets[e.bucket]?.fund===f'
    );

    // Independent button, no modification to existing forms.

    s = one(
        s,
        /\bbind\(\s*\)\s*;/,
        `bind();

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
        }`
    );

    // Remove revision labels from production UI.

    return s.replaceAll(
        'FINANCE R05 ·',
        'FINANCE ·'
    ).replaceAll(
        'Sổ Cloud R05 riêng · Không nhập song song R03.1.',
        'Sổ tài chính Cloud.'
    ).replaceAll(
        'Sandbox R05 · Dữ liệu giả.',
        'Emulator · Dữ liệu thử nghiệm.'
    ).replaceAll(
        ' R05 không nhập song song với R03.1.',
        ''
    );
});

// ====================================================
// 4. NPM COMMAND
// ====================================================

patch('package.json', s => {

    const p=JSON.parse(s);

    if(!p.scripts?.['finance:r05']){
        throw Error('Missing finance:r05');
    }

    p.scripts['finance:server']=
        p.scripts['finance:r05'];

    return JSON.stringify(p,null,2)+'\n';
});

// ====================================================
// 5. REGRESSION TEST
// ====================================================

const testPath='web/test/fund-catalog.test.mjs';

if(fs.existsSync(testPath)){
    throw Error('Test already exists');
}

edits.set(testPath,`
import test from 'node:test';
import assert from 'node:assert/strict';

import {
    emptyPrivate,
    emptyShared,
    fundCatalog
} from '../src/lib/finance-ledger.js';

import {
    transitionR05
} from '../src/lib/finance-r05-model.js';

test('persistent fund catalog across users and periods',()=>{

    const day='2026-12-11';

    const policy={
        members:['A','B'],
        custodian:'B',
        categories:{
            income:[],
            expense:[]
        },
        today:day
    };

    let s=emptyShared();

    let p={
        A:emptyPrivate('A'),
        B:emptyPrivate('B')
    };

    let i=0;

    const go=(uid,type,x={})=>{

        const r=transitionR05(
            p[uid],
            s,
            uid,
            {
                id:'c'+(++i),
                type,
                date:day,
                ...x
            },
            policy
        );

        p[uid]=r.privateState;

        s=JSON.parse(
            JSON.stringify(r.sharedState)
        );
    };

    go('A','join');
    go('B','join');

    go('A','create_fund',{
        name:'Du lịch'
    });

    const fid=Object.keys(s.fundTypes)[0];

    assert.equal(
        fundCatalog(s)[fid],
        'Du lịch'
    );

    assert.equal(
        Object.keys(s.buckets).length,
        0
    );

    assert.throws(
        ()=>go('B','create_fund',{
            name:'du lịch'
        }),
        /đã tồn tại/
    );

    go('B','plan',{
        period:'2026-12',
        fund:fid,
        amount:300000
    });

    go('A','plan',{
        period:'2027-01',
        fund:fid,
        amount:500000
    });

    assert.equal(
        s.buckets['2026-12_'+fid].cash,
        0
    );

    assert.equal(
        s.buckets['2027-01_'+fid].target,
        500000
    );

    assert.equal(
        fundCatalog(s)[fid],
        'Du lịch'
    );
});
`);

// ====================================================
// 6. SYNTAX VALIDATION
// ====================================================

for(const [p,s] of edits){

    if(/\.(m?js)$/.test(p)){

        const r=spawnSync(
            process.execPath,
            ['--input-type=module','--check'],
            {
                input:s,
                encoding:'utf8'
            }
        );

        if(r.status!==0){
            throw Error(p+'\n'+r.stderr);
        }
    }

    console.log('PATCH',p);
}

if(!apply){
    console.log('DRY RUN OK - no writes');
    process.exit(0);
}

// ====================================================
// 7. BACKUP, APPLY, TEST, ROLLBACK
// ====================================================

const backup=path.join(
    '.local',
    'fund-catalog-'+Date.now()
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

    for(const [p,s] of edits){

        fs.mkdirSync(
            path.dirname(p),
            {recursive:true}
        );

        fs.writeFileSync(p,s,'utf8');
    }

    const r=spawnSync(
        process.execPath,
        ['--test',testPath],
        {stdio:'inherit'}
    );

    if(r.status!==0){
        throw Error('Fund test failed');
    }

}catch(e){

    for(const p of edits.keys()){

        const d=path.join(backup,p);

        if(fs.existsSync(d)){
            fs.copyFileSync(d,p);
        }else if(fs.existsSync(p)){
            fs.unlinkSync(p);
        }
    }

    throw e;
}

console.log('PATCH OK. Backup:',backup);

