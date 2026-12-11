import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

import {
    initializeApp,
    cert,
    deleteApp
} from 'firebase-admin/app';

import {
    getFirestore,
    Timestamp
} from 'firebase-admin/firestore';

// ====================================================
// CONFIG
// ====================================================

const args=process.argv.slice(2);

const mode=args[0]??'--dry-run';

const projectId='theloveofus-6b8e1';

const names={
    finance_r05_private:'finance_private',
    finance_r05_shared:'finance_shared',
    finance_r05_commands:'finance_commands',
    finance_r05_migrations:'finance_migrations'
};

const gateway='scripts/finance-r05-server.mjs';

const ui='web/src/pages/finance-budget.js';

const edits=new Map();

const check=(v,m)=>{
    if(!v)throw Error(m);
};

const read=p=>fs.readFileSync(p,'utf8')
    .replace(/^\uFEFF/,'');

function renameNamespaces(s){

    for(const [oldName,newName] of Object.entries(names)){
        s=s.replaceAll(oldName,newName);
    }

    return s;
}

function canonicalPath(p){

    const parts=p.split('/');

    parts[0]=names[parts[0]]??parts[0];

    return parts.join('/');
}

function patch(p,fn){

    const old=read(p);
    const next=fn(old);

    if(next!==old)
        edits.set(p,next);
}

// ====================================================
// 1. POPUP DESIGN
// ====================================================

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

function prepareSource(){

    // Remove per-fund edit button.
    // Keep contribute, rollover and opening balance.

    patch(ui,s=>{

        if(s.includes('function polishDialog('))
            return s;

        const re=/let\s+buttons\s*=\s*member\s*\?\s*action\s*\(\s*b\s*\?\s*'Sửa kế hoạch'\s*:\s*'Lập kế hoạch'\s*,\s*'one'\s*,\s*f\s*\)\s*:\s*''\s*;/g;

        const count=[...s.matchAll(re)].length;

        check(
            count===1,
            'Cannot locate per-fund plan button'
        );

        s=s.replace(re,"let buttons='';");

        // Replace fieldsets with soft cards.

        check(
            s.includes('<fieldset data-plan=')&&
            s.includes('</fieldset>'),
            'Budget fieldset not found'
        );

        s=s.replace(
            '<fieldset data-plan=',
            '<section data-plan='
        ).replace(
            '</fieldset>',
            '</section>'
        ).replace(
            '<legend>${esc(name)}</legend>',
            '<h3>${esc(name)}</h3>'
        );

        // Notes: remove indentation caused by HTML
        // template whitespace.

        s=s.replace(
            />\s*\$\{esc\(b\.note\)\}\s*<\/small>/g,
            '>${esc(b.note)}</small>'
        );

        s=s.replaceAll(
            'white-space:pre-wrap;',
            'white-space:pre-line;'
        );

        check(
            s.includes('el.append(dlg);'),
            'Popup mount point not found'
        );

        s=s.replace(
            'el.append(dlg);',
            'el.append(dlg);\n            polishDialog(dlg,kind);'
        );

        return polishDialog.toString()+'\n\n'+s;
    });

    // Canonical collection paths.

    patch(gateway,renameNamespaces);

    // Prevent the historical migration utility
    // from recreating old collection namespaces.

    const legacyMigration=
        'scripts/migrate-finance-r05.mjs';

    if(fs.existsSync(legacyMigration))
        patch(legacyMigration,renameNamespaces);

    // Update local security rules.
    // Do not automatically deploy rules.

    for(const p of [
        'firebase/firestore.rules',
        'firebase/firestore.local.rules'
    ]){

        if(!fs.existsSync(p))continue;

        patch(p,s=>{

            s=renameNamespaces(s);

            if(!s.includes('match /finance_migrations/')){

                const anchor='match /{document=**}';

                check(
                    s.includes(anchor),
                    'Default deny rule missing: '+p
                );

                s=s.replace(
                    anchor,
                    'match /finance_migrations/{id} { allow read, write: if false; }\n    '+anchor
                );
            }

            return s;
        });
    }

    // Syntax validation.

    for(const [p,s] of edits){

        if(/\.(js|mjs)$/.test(p)){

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
                'Syntax error: '+p+'\n'+r.stderr
            );
        }

        console.log('SOURCE PATCH:',p);
    }

    const planned=edits.get(gateway)??read(gateway);

    for(const k of [
        'finance_private',
        'finance_shared',
        'finance_commands'
    ]){
        check(
            planned.includes(k),
            'Gateway namespace missing: '+k
        );
    }
}

// ====================================================
// 2. TYPE-PRESERVING BACKUP AND COMPARISON
// ====================================================

function encode(v){

    if(v instanceof Timestamp){

        return [
            'timestamp',
            v.seconds,
            v.nanoseconds
        ];
    }

    if(v===null)
        return ['null'];

    if(typeof v==='boolean')
        return ['boolean',v];

    if(typeof v==='string')
        return ['string',v];

    if(typeof v==='number'){

        check(
            Number.isFinite(v)&&
            (!Number.isInteger(v)||
                Number.isSafeInteger(v)),
            'Unsupported numeric value'
        );

        return ['number',v];
    }

    if(Array.isArray(v))
        return ['array',v.map(encode)];

    if(
        v&&typeof v==='object'&&
        (
            Object.getPrototypeOf(v)===Object.prototype||
            Object.getPrototypeOf(v)===null
        )
    ){

        return [
            'map',
            Object.keys(v).sort().map(
                k=>[k,encode(v[k])]
            )
        ];
    }

    throw Error(
        'Unsupported Firestore field type. No migration.'
    );
}

const equal=(a,b)=>
    JSON.stringify(encode(a))===
    JSON.stringify(encode(b));

// ====================================================
// 3. RECURSIVE COLLECTION SCAN
// ====================================================

async function scanCollection(col,out){

    const refs=await col.listDocuments();

    for(const ref of refs){

        const snap=await ref.get();

        if(snap.exists)
            out.set(ref.path,snap.data());

        // Parent document may not exist.
        // Still traverse command receipt subcollections.

        for(const child of await ref.listCollections()){
            await scanCollection(child,out);
        }
    }
}

async function scan(db,collections){

    const out=new Map();

    for(const name of collections){

        await scanCollection(
            db.collection(name),
            out
        );
    }

    return out;
}

function mappedSource(source){

    return new Map(
        [...source].map(
            ([p,data])=>[canonicalPath(p),data]
        )
    );
}

function verifyMaps(expected,actual,exact=true){

    if(exact)
        check(
            expected.size===actual.size,
            'Destination document count differs'
        );

    for(const [p,data] of expected){

        check(
            actual.has(p),
            'Missing destination document'
        );

        check(
            equal(data,actual.get(p)),
            'Destination data mismatch'
        );
    }
}

function report(map,collections){

    for(const name of collections){

        const n=[...map.keys()].filter(
            p=>p.startsWith(name+'/')
        ).length;

        console.log(name+': '+n+' documents');
    }
}

// ====================================================
// 4. SECURITY RULES CHECK
// ====================================================

function normalizeRules(s){

    return s.split(/\r?\n/)
        .map(x=>x.trim())
        .filter(x=>
            x&&
            !x.startsWith('//')&&
            !/^match \/finance_(?:r05_)?(?:private|shared|commands|migrations)\/.*\{\s*allow read, write: if false;\s*\}$/.test(x)
        )
        .join('\n');
}

async function checkCloudRules(credential){

    const token=(await credential.getAccessToken())
        .access_token;

    const base='https://firebaserules.googleapis.com/v1/';

    async function get(p){

        const r=await fetch(base+p,{
            headers:{
                Authorization:'Bearer '+token
            }
        });

        check(
            r.ok,
            'Cannot verify deployed Rules: HTTP '+r.status
        );

        return r.json();
    }

    const release=await get(
        'projects/'+projectId+'/releases/cloud.firestore'
    );

    check(
        typeof release.rulesetName==='string',
        'Missing deployed ruleset'
    );

    const ruleset=await get(release.rulesetName);

    const remote=ruleset.source?.files
        ?.map(f=>f.content)
        .join('\n');

    check(
        typeof remote==='string',
        'Cannot read deployed Rules source'
    );

    const local=read('firebase/firestore.rules');

    check(
        /match\s+\/\{document=\*\*\}\s*\{\s*allow read,\s*write:\s*if false;\s*\}/.test(local),
        'Default deny rule not found'
    );

    check(
        normalizeRules(remote)===normalizeRules(local),
        'Deployed Rules differ from local Rules. Review before migration.'
    );

    console.log('Cloud Rules comparison: PASS');
}

// ====================================================
// 5. BACKUP
// ====================================================

function saveBackup(source,dest){

    const local='.local';

    fs.mkdirSync(local,{recursive:true});

    const dir=fs.mkdtempSync(
        path.join(local,'finance-canonical-')
    );

    const ignored=spawnSync(
        'git',
        ['check-ignore','-q',dir+'/source.json']
    );

    check(
        ignored.status===0,
        'Backup directory is not gitignored'
    );

    const serialize=map=>
        [...map].map(
            ([p,data])=>({
                path:p,
                data:encode(data)
            })
        );

    fs.writeFileSync(
        path.join(dir,'source.json'),
        JSON.stringify(serialize(source),null,2),
        {flag:'wx'}
    );

    fs.writeFileSync(
        path.join(dir,'destination-before.json'),
        JSON.stringify(serialize(dest),null,2),
        {flag:'wx'}
    );

    for(const p of edits.keys()){

        const file=path.join(dir,'source-code',p);

        fs.mkdirSync(
            path.dirname(file),
            {recursive:true}
        );

        fs.copyFileSync(p,file);
    }

    console.log('BACKUP:',path.resolve(dir));

    return dir;
}

function applySource(backup){

    try{

        for(const [p,s] of edits)
            fs.writeFileSync(p,s,'utf8');

        const r=spawnSync(
            process.execPath,
            ['--test'],
            {stdio:'inherit'}
        );

        check(
            r.status===0,
            'Source tests failed'
        );

    }catch(e){

        for(const p of edits.keys()){

            fs.copyFileSync(
                path.join(backup,'source-code',p),
                p
            );
        }

        throw e;
    }

    console.log('SOURCE UPDATE PASS');
}

// ====================================================
// 6. DATABASE CUTOVER
// ====================================================


function verifyCutoverBaseline(source, dest) {

    const backups = fs.readdirSync(
        '.local',
        {withFileTypes:true}
    ).filter(e =>
        e.isDirectory() &&
        e.name.startsWith('finance-canonical-')
    );

    const candidates = [];

    for (const entry of backups) {

        const dir = path.join('.local', entry.name);

        const sourceFile = path.join(dir, 'source.json');

        const gatewayBackup = path.join(
            dir,
            'source-code',
            gateway
        );

        if (!fs.existsSync(sourceFile) ||
            !fs.existsSync(gatewayBackup))
            continue;

        const oldGateway =
            fs.readFileSync(gatewayBackup, 'utf8');

        if (!Object.keys(names).some(
            k => oldGateway.includes(k)
        )) continue;

        const rows = JSON.parse(
            fs.readFileSync(sourceFile, 'utf8')
        );

        const baseline = new Map(
            rows.map(r => [r.path, r.data])
        );

        if (baseline.size !== rows.length)
            continue;

        if (!baseline.has('finance_r05_shared/main'))
            continue;

        const match = [...source].every(
            ([p, data]) =>
                baseline.has(p) &&
                JSON.stringify(baseline.get(p)) ===
                JSON.stringify(encode(data))
        );

        if (match) {
            candidates.push({dir, baseline});
        }
    }

    check(
        candidates.length > 0,
        'No matching original cutover backup. Do not delete.'
    );

    const {dir, baseline} = candidates[0];

    // Decode the typed backup for comparison.

    function decode(v) {

        switch (v[0]) {

            case 'null':
                return null;

            case 'boolean':
            case 'number':
            case 'string':
                return v[1];

            case 'timestamp':
                return new Timestamp(v[1], v[2]);

            case 'array':
                return v[1].map(decode);

            case 'map':
                return Object.fromEntries(
                    v[1].map(([k,x]) => [k,decode(x)])
                );

            default:
                throw Error('Unknown backup data type');
        }
    }

    function preserveKeys(old, current, key) {

        check(
            Object.keys(old[key] ?? {}).every(
                k => Object.hasOwn(current[key] ?? {}, k)
            ),
            'Missing historical key in ' + key
        );
    }

    function preserveEvents(old, current) {

        check(
            Array.isArray(old.events) &&
            Array.isArray(current.events),
            'Invalid event history'
        );

        for (const event of old.events) {

            const match = current.events.some(e =>
                e.id === event.id &&
                Object.entries(event).every(
                    ([k,v]) =>
                        k === 'reversed' ||
                        (
                            Object.hasOwn(e,k) &&
                            equal(v,e[k])
                        )
                )
            );

            check(
                match,
                'Historical event missing or modified'
            );
        }
    }

    let verified = 0;

    for (const [oldPath, encoded] of baseline) {

        const newPath = canonicalPath(oldPath);

        check(
            dest.has(newPath),
            'Missing canonical document'
        );

        const old = decode(encoded);
        const current = dest.get(newPath);

        if (
            oldPath.startsWith('finance_r05_commands/') ||
            oldPath.startsWith('finance_r05_migrations/')
        ) {

            check(
                equal(old,current),
                'Historical receipt or migration marker changed'
            );

        } else if (
            oldPath.startsWith('finance_r05_private/')
        ) {

            check(
                old.owner === current.owner,
                'Private ledger owner changed'
            );

            preserveKeys(old,current,'accounts');
            preserveEvents(old,current);

        } else if (
            oldPath.startsWith('finance_r05_shared/')
        ) {

            preserveKeys(old,current,'buckets');
            preserveKeys(old,current,'fundTypes');
            preserveKeys(old,current,'contributions');
            preserveKeys(old,current,'claims');
            preserveEvents(old,current);

            check(
                (old.members ?? []).every(
                    u => (current.members ?? []).includes(u)
                ),
                'Historical member missing'
            );

        } else {

            throw Error('Unexpected legacy document');
        }

        verified++;
    }

    console.log('Original cutover backup:',dir);

    console.log(
        'BASELINE VERIFIED:',
        verified,
        'historical documents preserved'
    );

    console.log(
        'New canonical transactions are retained.'
    );
}


async function main(){

    check(
        args.length<=1&&
        ['--dry-run','--apply','--prune'].includes(mode),
        'Use --dry-run, --apply or --prune'
    );

    check(
        !process.env.FIRESTORE_EMULATOR_HOST&&
        !process.env.FIREBASE_AUTH_EMULATOR_HOST,
        'Emulator environment detected'
    );

    const credentialPath=
        process.env.GOOGLE_APPLICATION_CREDENTIALS;

    check(
        credentialPath&&fs.existsSync(credentialPath),
        'Missing GOOGLE_APPLICATION_CREDENTIALS'
    );

    const key=JSON.parse(
        fs.readFileSync(credentialPath,'utf8')
    );

    check(
        key.type==='service_account'&&
        key.project_id===projectId,
        'Wrong Firebase project'
    );

    if(mode!=='--prune'){
        prepareSource();
    }else{

        const s=read(gateway);

        check(
            !Object.keys(names).some(k=>s.includes(k)),
            'Gateway still uses old namespaces'
        );
    }

    const credential=cert(key);

    const app=initializeApp({
        credential,
        projectId
    });

    const oldNames=Object.keys(names);
    const newNames=Object.values(names);

    try{

        const db=getFirestore(app);

        await checkCloudRules(credential);

        const source=await scan(db,oldNames);

        const dest=await scan(db,newNames);

        const expected=mappedSource(source);

        console.log('\nSOURCE:');
        report(source,oldNames);

        console.log('\nDESTINATION:');
        report(dest,newNames);

        // --------------------------------------------
        // PRUNE AFTER SUCCESSFUL CUTOVER
        // --------------------------------------------

        if(mode==='--prune'){

            if(!source.size){

                console.log(
                    'No old collection documents remain.'
                );

                return;
            }

            verifyCutoverBaseline(source,dest);

            if(process.env.FINANCE_PRUNE_CHECK==='1'){
                console.log('PRUNE CHECK PASS - zero writes');
                return;
            }

            const backup=saveBackup(source,dest);

            const ordered=[...source.keys()].sort(
                (a,b)=>
                    b.split('/').length-
                    a.split('/').length
            );

            for(const p of ordered){

                await db.runTransaction(async tx=>{

                    const a=db.doc(p);

                    const b=db.doc(canonicalPath(p));

                    const [oldDoc,newDoc]=
                        await tx.getAll(a,b);

                    check(
                        oldDoc.exists&&newDoc.exists&&
                        equal(oldDoc.data(),source.get(p))&&
                        equal(newDoc.data(),dest.get(canonicalPath(p))),
                        'Document changed; cleanup stopped'
                    );

                    tx.delete(a);
                });
            }

            const remaining=await scan(db,oldNames);

            check(
                remaining.size===0,
                'Old documents still remain'
            );

            const final=await scan(db,newNames);

            verifyMaps(dest,final,true);

            console.log(
                'CLEANUP COMPLETE. Old namespaces removed.'
            );

            console.log('Backup retained:',backup);

            return;
        }

        // --------------------------------------------
        // COPY PLAN / CONFLICT DETECTION
        // --------------------------------------------

        check(
            source.size>0,
            'Old namespace has no data. Stop.'
        );

        check(
            source.has('finance_r05_shared/main'),
            'Shared source ledger missing'
        );

        for(const [p,data] of dest){

            check(
                expected.has(p)&&
                equal(expected.get(p),data),
                'Destination contains conflicting data'
            );
        }

        const pending=[...expected].filter(
            ([p])=>!dest.has(p)
        );

        console.log(
            '\nDocuments to copy:',pending.length
        );

        if(mode==='--dry-run'){

            console.log(
                'DRY RUN READY - zero Cloud writes'
            );

            return;
        }

        // --------------------------------------------
        // APPLY
        // --------------------------------------------

        const backup=saveBackup(source,dest);

        for(let i=0;i<pending.length;i+=100){

            const batch=db.batch();

            for(const [p,data] of pending.slice(i,i+100)){

                // Never overwrite destination data.

                batch.create(db.doc(p),data);
            }

            await batch.commit();
        }

        const sourceAfter=await scan(db,oldNames);

        const destAfter=await scan(db,newNames);

        verifyMaps(source,sourceAfter,true);

        verifyMaps(expected,destAfter,true);

        console.log('DATABASE COPY VERIFIED');

        applySource(backup);

        console.log('\nCUTOVER READY');

        console.log(
            'Old collections retained until --prune.'
        );

    }finally{

        await deleteApp(app);
    }
}

main().catch(e=>{

    console.error('BLOCKED:',e.message);

    process.exitCode=1;
});

