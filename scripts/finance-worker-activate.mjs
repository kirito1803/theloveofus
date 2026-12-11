import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

const raw=process.argv[2];

if(!raw)
    throw Error('Provide workers.dev URL');

const url=new URL(raw);

if(
    url.protocol!=='https:'||
    !url.hostname.endsWith('.workers.dev')||
    url.username||url.password||
    url.search||url.hash||
    url.pathname!=='/'
){
    throw Error('Invalid Workers URL');
}

const endpoint=url.origin+'/finance/';

const origin='http://localhost:5173';

function check(v,m){
    if(!v)throw Error(m);
}

async function smokeTest(){

    const pre=await fetch(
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
        pre.status===204&&
        pre.headers.get(
            'access-control-allow-origin'
        )===origin,
        'CORS preflight failed'
    );

    console.log('PASS CORS');

    const denied=await fetch(
        endpoint+'snapshot',
        {
            headers:{Origin:origin}
        }
    );

    check(
        denied.status===401,
        'Unauthenticated request was not rejected'
    );

    console.log('PASS unauthenticated request');

    const invalid=await fetch(
        endpoint+'snapshot',
        {
            headers:{
                Origin:origin,
                Authorization:'Bearer invalid-token'
            }
        }
    );

    check(
        invalid.status===401,
        'Invalid token was not rejected or secrets are missing'
    );

    console.log('PASS invalid token');

    const foreign=await fetch(
        endpoint+'snapshot',
        {
            headers:{
                Origin:'https://example.invalid'
            }
        }
    );

    check(
        foreign.status===403,
        'Foreign origin was not rejected'
    );

    console.log('PASS origin restriction');
}

await smokeTest();

const file='web/src/data/finance-r05.js';

let source=fs.readFileSync(file,'utf8')
    .replace(/^\uFEFF/,'');

function replaceOnce(re,replacement){

    const matches=[...source.matchAll(
        new RegExp(
            re.source,
            re.flags.replace('g','')+'g'
        )
    )];

    check(
        matches.length===1,
        'Source mismatch: '+re
    );

    source=source.replace(
        re,
        ()=>replacement
    );
}

// Localhost restriction applies only to Emulator.

replaceOnce(
    /^\s*if\(!\['localhost','127\.0\.0\.1'\]\.includes\(location\.hostname\).*$/m,
    `if(client.mode==='emulator'&&(
        !['localhost','127.0.0.1'].includes(location.hostname)||
        location.port!==String(policy.web_port)
    ))throw Error('Emulator chỉ dùng trên localhost');`
);

// Cloud => Worker.
// Emulator => retain existing local API.

replaceOnce(
    /const base=`http:\/\/127\.0\.0\.1:\$\{policy\.api_port\}\/finance\/`;/,
    `const base=client.mode==='cloud'
        ?${JSON.stringify(endpoint)}
        :\`http://127.0.0.1:\${policy.api_port}/finance/\`;`
);

source=source.replaceAll(
    'API R05',
    'Finance API'
);

const syntax=spawnSync(
    process.execPath,
    ['--input-type=module','--check'],
    {
        input:source,
        encoding:'utf8'
    }
);

check(
    syntax.status===0,
    syntax.stderr
);

const backup=
    '.local/finance-worker/adapter-before.js';

check(
    !fs.existsSync(backup),
    'Adapter backup already exists'
);

fs.mkdirSync(
    path.dirname(backup),
    {recursive:true}
);

fs.copyFileSync(file,backup);

fs.writeFileSync(file,source,'utf8');

console.log('CLOUD WORKER API ACTIVATED');
console.log('Endpoint:',endpoint);
console.log('Backup:',backup);

