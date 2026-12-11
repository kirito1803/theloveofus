import {
    emptyPrivate,
    emptyShared
} from '../../web/src/lib/finance-ledger.js';

import {
    transitionR05,
    validateCommand
} from '../../web/src/lib/finance-r05-model.js';

import {
    todayISO
} from '../../web/src/lib/date.js';

import appConfig from '../../config/app.config.json';
import categories from '../../config/categories.json';

const PROJECT='theloveofus-6b8e1';

const DB=
    `projects/${PROJECT}/databases/(default)`;

const ROOT=
    `https://firestore.googleapis.com/v1/${DB}/documents`;

const policy=appConfig.finance.r05;

const ORIGINS=new Set([
    `http://localhost:${policy.web_port}`,
    `http://127.0.0.1:${policy.web_port}`,
    `https://${PROJECT}.web.app`,
    `https://${PROJECT}.firebaseapp.com`
]);

const encoder=new TextEncoder();

function parseSecret(value, name) {
    if (typeof value !== 'string' || !value.trim()) {
        throw new ApiError(
            503, 'MISSING_SECRET: ' + name
        );
    }

    try {
        return JSON.parse(value.trim());
    } catch {
        throw new ApiError(
            503, 'INVALID_SECRET_JSON: ' + name
        );
    }
}
const decoder=new TextDecoder();

const RSA={
    name:'RSASSA-PKCS1-v1_5',
    hash:'SHA-256'
};

let oauthCache=null;
let jwksCache=null;

class ApiError extends Error{

    constructor(status,message){
        super(message);
        this.status=status;
    }
}

class GoogleError extends Error{

    constructor(status,code){
        super('Google API failure');
        this.status=status;
        this.code=code;
    }
}

const check=(condition,status,message)=>{
    if(!condition)
        throw new ApiError(status,message);
};

const uidOK=v=>
    typeof v==='string'&&
    /^[A-Za-z0-9_-]{1,100}$/.test(v)&&
    !['__proto__','constructor','prototype']
        .includes(v);

// ====================================================
// 01. CONFIGURATION
// ====================================================

function configuration(env){

    check(
        env.FIREBASE_SERVICE_ACCOUNT&&
        env.FINANCE_ROSTER,
        503,
        'Finance API chưa được cấu hình'
    );

    const key=parseSecret(
        env.FIREBASE_SERVICE_ACCOUNT,
        'FIREBASE_SERVICE_ACCOUNT'
    );

    const roster=parseSecret(
        env.FINANCE_ROSTER,
        'FINANCE_ROSTER'
    );

    const {members,custodian}=roster;

    check(
        key.type==='service_account'&&
        key.project_id===PROJECT&&
        typeof key.private_key==='string'&&
        typeof key.client_email==='string',
        503,
        'Firebase credential không hợp lệ'
    );

    check(
        Array.isArray(members)&&
        members.length===2&&
        new Set(members).size===2&&
        members.every(uidOK)&&
        members.includes(custodian),
        503,
        'Cấu hình thành viên không hợp lệ'
    );

    return {key,members,custodian};
}

// ====================================================
// 02. JWT AND GOOGLE OAUTH
// ====================================================

function base64url(bytes){

    return btoa(
        String.fromCharCode(...new Uint8Array(bytes))
    )
        .replaceAll('+','-')
        .replaceAll('/','_')
        .replace(/=+$/,'');
}

function unbase64url(s){

    const v=s.replaceAll('-','+')
        .replaceAll('_','/');

    const padded=
        v+'='.repeat((4-v.length%4)%4);

    return Uint8Array.from(
        atob(padded),
        c=>c.charCodeAt(0)
    );
}

const jwtPart=x=>
    base64url(
        encoder.encode(JSON.stringify(x))
    );

const parsePart=s=>
    JSON.parse(
        decoder.decode(unbase64url(s))
    );

async function googleJSON(url,options={}){

    const response=await fetch(url,{
        ...options,
        redirect:'manual'
    });

    let data;

    try{
        data=await response.json();
    }catch{
        throw new GoogleError(
            response.status,
            'INVALID_RESPONSE'
        );
    }

    if(!response.ok){

        throw new GoogleError(
            response.status,
            data?.error?.status??
            'GOOGLE_API_ERROR'
        );
    }

    return data;
}

async function googleToken(key){

    const now=Math.floor(Date.now()/1000);

    const cacheId=
        key.client_email+':'+key.private_key_id;

    if(
        oauthCache?.id===cacheId&&
        oauthCache.expires>now+120
    ){
        return oauthCache.token;
    }

    const pem=key.private_key
        .replace(/-----BEGIN PRIVATE KEY-----/g,'')
        .replace(/-----END PRIVATE KEY-----/g,'')
        .replace(/\s/g,'');

    const bytes=Uint8Array.from(
        atob(pem),
        c=>c.charCodeAt(0)
    );

    console.log('[FINANCE_STEP] 04 - Import service account private key');
    const privateKey=await crypto.subtle.importKey(
        'pkcs8',
        bytes,
        RSA,
        false,
        ['sign']
    );

    const claims={
        iss:key.client_email,
        scope:[
            'https://www.googleapis.com/auth/datastore',
            'https://www.googleapis.com/auth/identitytoolkit'
        ].join(' '),
        aud:'https://oauth2.googleapis.com/token',
        iat:now,
        exp:now+3600
    };

    const unsigned=
        jwtPart({
            alg:'RS256',
            typ:'JWT',
            kid:key.private_key_id
        })+'.'+jwtPart(claims);

    console.log('[FINANCE_STEP] 05 - Sign Google OAuth assertion');
    const signature=await crypto.subtle.sign(
        RSA.name,
        privateKey,
        encoder.encode(unsigned)
    );

    const assertion=
        unsigned+'.'+base64url(signature);

    console.log('[FINANCE_STEP] 06 - Exchange Google OAuth token');
    const data=await googleJSON(
        'https://oauth2.googleapis.com/token',
        {
            method:'POST',
            headers:{
                'Content-Type':
                    'application/x-www-form-urlencoded'
            },
            body:new URLSearchParams({
                grant_type:
                    'urn:ietf:params:oauth:grant-type:jwt-bearer',
                assertion
            })
        }
    );

    check(
        typeof data.access_token==='string',
        503,
        'Không thể xác thực Google API'
    );

    oauthCache={
        id:cacheId,
        token:data.access_token,
        expires:now+Number(data.expires_in??3600)
    };

    return oauthCache.token;
}

// ====================================================
// 03. FIREBASE ID TOKEN VERIFICATION
// ====================================================

async function publicKeys(){

    if(jwksCache?.expires>Date.now())
        return jwksCache.keys;

    const response=await fetch(
        'https://www.googleapis.com/service_accounts/v1/jwk/'+
        'securetoken@system.gserviceaccount.com',
        {redirect:'manual'}
    );

    check(
        response.ok,
        503,
        'Không thể lấy khóa xác thực Firebase'
    );

    const data=await response.json();

    check(
        Array.isArray(data.keys),
        503,
        'Khóa xác thực Firebase không hợp lệ'
    );

    const maxAge=Number(
        /max-age=(\d+)/i.exec(
            response.headers.get('cache-control')??''
        )?.[1]??300
    );

    jwksCache={
        keys:data.keys,
        expires:Date.now()+
            Math.min(maxAge,3600)*1000
    };

    return jwksCache.keys;
}

async function verifyIdentity(request,cfg){

    const token=/^Bearer (\S+)$/.exec(
        request.headers.get('Authorization')??''
    )?.[1];

    check(
        token&&token.length<=16384,
        401,
        'Cần đăng nhập Firebase'
    );

    let parts,header,claims;

    try{

        parts=token.split('.');

        if(parts.length!==3)
            throw Error('JWT');

        header=parsePart(parts[0]);
        claims=parsePart(parts[1]);

    }catch{

        throw new ApiError(
            401,'Firebase ID token không hợp lệ'
        );
    }

    const now=Math.floor(Date.now()/1000);

    check(
        header?.alg==='RS256'&&
        typeof header.kid==='string'&&
        claims?.aud===PROJECT&&
        claims.iss===`https://securetoken.google.com/${PROJECT}`&&
        uidOK(claims.sub)&&
        Number.isSafeInteger(claims.exp)&&
        Number.isSafeInteger(claims.iat)&&
        Number.isSafeInteger(claims.auth_time)&&
        claims.exp>now&&
        claims.iat<=now&&
        claims.auth_time<=now&&
        !claims.firebase?.tenant,
        401,
        'Firebase ID token không hợp lệ'
    );

    check(
        cfg.members.includes(claims.sub),
        403,
        'Không thuộc hai thành viên được cấp quyền'
    );

    console.log('[FINANCE_STEP] 01 - Fetch Firebase public keys');
    const jwk=(await publicKeys()).find(
        k=>k.kid===header.kid&&k.kty==='RSA'
    );

    check(
        jwk,
        401,
        'Không tìm thấy khóa xác thực Firebase'
    );

    console.log('[FINANCE_STEP] 02 - Public key found');
    let verified=false;

    try{

        const publicKey=await crypto.subtle.importKey(
            'jwk',jwk,RSA,false,['verify']
        );

        verified=await crypto.subtle.verify(
            RSA.name,
            publicKey,
            unbase64url(parts[2]),
            encoder.encode(parts[0]+'.'+parts[1])
        );

    }catch{

        throw new ApiError(
            401,'Chữ ký Firebase không hợp lệ'
        );
    }

    check(
        verified,
        401,
        'Chữ ký Firebase không hợp lệ'
    );

    console.log('[FINANCE_STEP] 03 - JWT verified, obtaining Google token');
    const accessToken=await googleToken(cfg.key);

    // Equivalent to checking revoked/disabled users.

    console.log('[FINANCE_STEP] 07 - Lookup Firebase account');
    const account=await googleJSON(
        'https://identitytoolkit.googleapis.com/v1/accounts:lookup',
        {
            method:'POST',
            headers:{
                Authorization:'Bearer '+accessToken,
                'Content-Type':'application/json'
            },
            body:JSON.stringify({
                localId:[claims.sub],
                targetProjectId:PROJECT
            })
        }
    );

    console.log('[FINANCE_STEP] 08 - Firebase account response received');
    const user=account.users?.find(
        u=>u.localId===claims.sub
    );

    check(
        user&&
        user.disabled!==true&&
        claims.auth_time>=Number(user.validSince??0),
        401,
        'Phiên Firebase đã hết hiệu lực hoặc bị thu hồi'
    );

    return {
        uid:claims.sub,
        accessToken
    };
}

// ====================================================
// 04. FIRESTORE VALUE CODEC
// ====================================================

function fieldsOf(object){

    return Object.fromEntries(
        Object.entries(object).map(
            ([k,v])=>[k,encodeValue(v)]
        )
    );
}

function encodeValue(v){

    if(v===null)
        return {nullValue:null};

    if(typeof v==='string')
        return {stringValue:v};

    if(typeof v==='boolean')
        return {booleanValue:v};

    if(typeof v==='number'){

        if(!Number.isSafeInteger(v))
            throw Error('Invalid ledger number');

        return {integerValue:String(v)};
    }

    if(Array.isArray(v))
        return {
            arrayValue:{
                values:v.map(encodeValue)
            }
        };

    if(v&&typeof v==='object')
        return {
            mapValue:{
                fields:fieldsOf(v)
            }
        };

    throw Error('Unsupported Firestore value');
}

function decodeFields(fields={}){

    return Object.fromEntries(
        Object.entries(fields).map(
            ([k,v])=>[k,decodeValue(v)]
        )
    );
}

function decodeValue(v){

    if('nullValue' in v)return null;

    if('stringValue' in v)
        return v.stringValue;

    if('booleanValue' in v)
        return v.booleanValue;

    if('integerValue' in v){

        const n=Number(v.integerValue);

        if(!Number.isSafeInteger(n))
            throw Error('Unsafe integer');

        return n;
    }

    if('arrayValue' in v)
        return (v.arrayValue.values??[])
            .map(decodeValue);

    if('mapValue' in v)
        return decodeFields(
            v.mapValue.fields??{}
        );

    throw Error('Unsupported ledger field type');
}

// ====================================================
// 05. FIRESTORE REST TRANSACTIONS
// ====================================================

function firestore(token){

    const post=(method,body)=>
        googleJSON(ROOT+':'+method,{
            method:'POST',
            headers:{
                Authorization:'Bearer '+token,
                'Content-Type':'application/json'
            },
            body:JSON.stringify(body)
        });

    return {
        post,

        async begin(readOnly){

            const result=await post(
                'beginTransaction',
                {
                    options:readOnly
                        ?{readOnly:{}}
                        :{readWrite:{}}
                }
            );

            if(!result.transaction)
                throw Error('Missing transaction');

            return result.transaction;
        },

        async getAll(transaction,names){

            const result=await post(
                'batchGet',
                {
                    documents:names,
                    transaction
                }
            );

            if(!Array.isArray(result))
                throw Error('Invalid batchGet response');

            const found=new Map();

            for(const row of result){

                if(row.found){

                    found.set(
                        row.found.name,
                        row.found
                    );

                }else if(row.missing){

                    found.set(row.missing,null);

                }else if(row.error){

                    throw new GoogleError(
                        503,
                        row.error.status??'BATCH_GET'
                    );
                }
            }

            if(!names.every(n=>found.has(n)))
                throw Error('Incomplete transaction read');

            return names.map(n=>found.get(n));
        },

        async commit(transaction,writes){

            return post('commit',{
                transaction,writes
            });
        },

        async rollback(transaction){

            try{

                await post('rollback',{
                    transaction
                });

            }catch{
                // No application data is logged.
            }
        }
    };
}

const doc=p=>`${DB}/documents/${p}`;

const memberDoc=uid=>
    doc(`members/${uid}`);

const privateDoc=uid=>
    doc(`finance_private/${uid}`);

const sharedDoc=
    doc('finance_shared/main');

const receiptDoc=(uid,id)=>
    doc(`finance_commands/${uid}/entries/${id}`);

function requireMember(m){

    check(
        m?.fields?.active?.booleanValue===true,
        403,
        'Membership không hoạt động'
    );
}

function readState(a,b,uid,cfg){

    const p=a
        ?decodeFields(a.fields)
        :emptyPrivate(uid);

    const s=b
        ?decodeFields(b.fields)
        :emptyShared();

    check(
        p.owner===uid&&
        Array.isArray(s.members)&&
        s.members.every(x=>cfg.members.includes(x))&&
        new Set(s.members).size===s.members.length&&
        (!s.custodian||s.custodian===cfg.custodian),
        409,
        'Sổ không khớp cấu hình thành viên'
    );

    return {
        privateState:p,
        sharedState:s
    };
}

async function fingerprint(cmd){

    // Same algorithm as the original local gateway.

    const canonical=JSON.stringify(
        Object.fromEntries(
            Object.entries(cmd).sort(
                ([a],[b])=>a.localeCompare(b)
            )
        )
    );

    const bytes=await crypto.subtle.digest(
        'SHA-256',
        encoder.encode(canonical)
    );

    return [...new Uint8Array(bytes)]
        .map(x=>x.toString(16).padStart(2,'0'))
        .join('');
}

function setDocument(name,data){

    return {
        update:{
            name,
            fields:fieldsOf(data)
        }
    };
}

// ====================================================
// 06. READ SNAPSHOT
// ====================================================

async function snapshot(db,uid,cfg){

    const tx=await db.begin(true);

    try{

        const [m,a,b]=await db.getAll(
            tx,
            [
                memberDoc(uid),
                privateDoc(uid),
                sharedDoc
            ]
        );

        requireMember(m);

        return {
            ...readState(a,b,uid,cfg),
            environment:'cloud',
            canCustody:uid===cfg.custodian
        };

    }finally{

        await db.rollback(tx);
    }
}

// ====================================================
// 07. EXECUTE COMMAND
// ====================================================

async function execute(db,uid,cfg,cmd){

    const today=todayISO();

    try{

        validateCommand(cmd,categories,today);

    }catch(e){

        throw new ApiError(400,e.message);
    }

    const hash=await fingerprint(cmd);

    const receipt=receiptDoc(uid,cmd.id);

    for(let attempt=0;attempt<2;attempt++){

        const tx=await db.begin(false);

        let committed=false;

        try{

            const [m,a,b,r]=await db.getAll(
                tx,
                [
                    memberDoc(uid),
                    privateDoc(uid),
                    sharedDoc,
                    receipt
                ]
            );

            requireMember(m);

            if(r){

                check(
                    r.fields?.fingerprint?.stringValue===hash,
                    409,
                    'ID lệnh đã được sử dụng với nội dung khác'
                );

                return {
                    id:cmd.id,
                    replayed:true
                };
            }

            const state=readState(
                a,b,uid,cfg
            );

            let next;

            try{

                next=transitionR05(
                    state.privateState,
                    state.sharedState,
                    uid,
                    cmd,
                    {
                        members:cfg.members,
                        custodian:cfg.custodian,
                        categories,
                        today,
                        maxStateBytes:
                            policy.max_state_bytes
                    }
                );

            }catch(e){

                throw new ApiError(400,e.message);
            }

            const writes=[];

            if(
                JSON.stringify(next.privateState)!==
                JSON.stringify(state.privateState)
            ){

                writes.push(
                    setDocument(
                        privateDoc(uid),
                        next.privateState
                    )
                );
            }

            if(
                JSON.stringify(next.sharedState)!==
                JSON.stringify(state.sharedState)
            ){

                writes.push(
                    setDocument(
                        sharedDoc,
                        next.sharedState
                    )
                );
            }

            // Receipt is created atomically with the ledger.

            writes.push({

                update:{
                    name:receipt,
                    fields:{
                        fingerprint:{
                            stringValue:hash
                        }
                    }
                },

                currentDocument:{
                    exists:false
                },

                updateTransforms:[
                    {
                        fieldPath:'created_at',
                        setToServerValue:'REQUEST_TIME'
                    }
                ]
            });

            await db.commit(tx,writes);

            committed=true;

            return {
                id:cmd.id,
                replayed:false
            };

        }catch(e){

            if(
                e instanceof GoogleError&&
                e.code==='ABORTED'&&
                attempt===0
            ){
                continue;
            }

            throw e;

        }finally{

            if(!committed)
                await db.rollback(tx);
        }
    }

    throw new ApiError(
        503,
        'Giao dịch đang xung đột. Hãy thử lại cùng lệnh.'
    );
}

// ====================================================
// 08. HTTP REQUEST LIMIT
// ====================================================

async function readBody(request){

    check(
        request.headers.get('content-type')
            ?.split(';')[0].trim().toLowerCase()
            ==='application/json',
        415,
        'Yêu cầu JSON'
    );

    check(
        request.body,
        400,
        'Thiếu nội dung lệnh'
    );

    const reader=request.body.getReader();

    const chunks=[];

    let size=0;

    while(true){

        const {done,value}=await reader.read();

        if(done)break;

        size+=value.byteLength;

        if(size>policy.max_request_bytes){

            await reader.cancel();

            throw new ApiError(
                413,'Request quá lớn'
            );
        }

        chunks.push(value);
    }

    const bytes=new Uint8Array(size);

    let offset=0;

    for(const chunk of chunks){

        bytes.set(chunk,offset);
        offset+=chunk.byteLength;
    }

    try{

        return JSON.parse(decoder.decode(bytes));

    }catch{

        throw new ApiError(
            400,'JSON không hợp lệ'
        );
    }
}

// ====================================================
// 09. WORKER ENTRY POINT
// ====================================================

export default {

    async fetch(request,env){

        let stage='request';
        const origin=request.headers.get('Origin');

        const headers=new Headers({
            'Content-Type':
                'application/json; charset=utf-8',
            'Cache-Control':'no-store',
            'X-Content-Type-Options':'nosniff',
            'Vary':'Origin'
        });

        headers.set('X-Finance-Build','finance-diag-03');

        const send=(status,data)=>
            new Response(
                JSON.stringify(data),
                {status,headers}
            );

        if(origin&&!ORIGINS.has(origin))
            return send(403,{
                error:'Origin not allowed'
            });

        if(origin)
            headers.set(
                'Access-Control-Allow-Origin',
                origin
            );

        const pathname=new URL(request.url).pathname;

        if(![
            '/finance/snapshot',
            '/finance/execute'
        ].includes(pathname)){

            return send(404,{
                error:'API không tồn tại'
            });
        }

        if(request.method==='OPTIONS'){

            headers.set(
                'Access-Control-Allow-Headers',
                'Authorization, Content-Type'
            );

            headers.set(
                'Access-Control-Allow-Methods',
                'GET, POST, OPTIONS'
            );

            return new Response(
                null,
                {status:204,headers}
            );
        }

        try{

            check(
                request.headers.has('Authorization'),
                401,
                'Cần đăng nhập Firebase'
            );

            stage='configuration';
            const cfg=configuration(env);
            stage='verify_identity';

            const {uid,accessToken}=
                await verifyIdentity(request,cfg);

            stage='firestore';
            const db=firestore(accessToken);

            if(
                request.method==='GET'&&
                pathname==='/finance/snapshot'
            ){

                return send(
                    200,
                    await snapshot(db,uid,cfg)
                );
            }

            if(
                request.method==='POST'&&
                pathname==='/finance/execute'
            ){

                const cmd=await readBody(request);

                return send(
                    200,
                    await execute(db,uid,cfg,cmd)
                );
            }

            return send(405,{
                error:'Method not allowed'
            });

        }catch(e){

            headers.set('X-Finance-Stage',stage);

            const safeMessage = String(e.message ?? '')
        .replace(/-----BEGIN[\s\S]*?-----END[^-]*-----/g,
            '[REDACTED KEY]')
        .replace(/[A-Za-z0-9_+\/=.-]{40,}/g,
            '[REDACTED]')
        .slice(0,300);

            console.error('[FINANCE_DIAG]', {
                message: safeMessage,
                stack: String(e.stack ?? '')
                    .split('\n')
                    .slice(1,5)
                    .map(line => line.slice(0,200)),
                stage,
                type:e.name,
                status:e.status??null,
                code:e.code??null
            });

            if(e instanceof ApiError)
                return send(
                    e.status,
                    {error:e.message}
                );

            return send(503,{

                error:
                    'Backend chưa thể xác nhận kết quả. '+
                    'Hãy kiểm tra sổ trước khi nhập lệnh khác.'

            });
        }
    }
};

