// Browser sends only authenticated commands. No Admin SDK or credentials here.
export async function createR05DataSource(config){
 const client=await (await import('../lib/firebase-client.js')).getFirebaseClient();
 const uid=client.auth.currentUser?.uid;if(!uid)throw Error('Cần đăng nhập');
 const policy = config?.app?.finance?.r05;

    if (!policy?.web_port || !policy?.api_port) {
        throw Error(
            'Thiếu finance.r05 trong config. '
            + 'Chạy npm run sync-config rồi tải lại.'
        );
    }
if(client.mode==='emulator'&&(
        !['localhost','127.0.0.1'].includes(location.hostname)||
        location.port!==String(policy.web_port)
    ))throw Error('Emulator chỉ dùng trên localhost');
 if(!((client.mode==='cloud'&&client.projectId==='theloveofus-6b8e1')||(client.mode==='emulator'&&client.projectId==='demo-theloveofus')))throw Error('Sai Firebase project');
 const base=client.mode==='cloud'
        ?"https://theloveofus-finance.theloveofus-finance.workers.dev/finance/"
        :`http://127.0.0.1:${policy.api_port}/finance/`;
 let pending=null;
 async function api(path,cmd){if(client.auth.currentUser?.uid!==uid)throw Error('Phiên đã thay đổi');const token=await client.auth.currentUser.getIdToken();let r;try{r=await fetch(base+path,{method:cmd?'POST':'GET',headers:{Authorization:'Bearer '+token,...(cmd?{'Content-Type':'application/json'}:{})},...(cmd?{body:JSON.stringify(cmd)}:{}),cache:'no-store'});}catch{throw Error('Không kết nối được Finance API. Nếu vừa lưu, làm mới sổ trước khi thử lại.');}const result=await r.json();if(!r.ok){const error=Error(result.error??'API lỗi');error.status=r.status;throw error;}return result;}
 async function snapshot(){const s=await api('snapshot');if(s.environment!==client.mode)throw Error('API đang chạy sai môi trường');return s;}
 const initial=await snapshot();
 async function execute(input){const fingerprint=JSON.stringify(input);if(pending&&pending.fingerprint!==fingerprint)throw Error('Lệnh trước chưa rõ kết quả. Làm mới trang và kiểm tra sổ trước khi nhập lệnh khác.');const cmd=pending?.cmd??{...input,id:crypto.randomUUID()};pending={fingerprint,cmd};try{const r=await api('execute',cmd);pending=null;return r.id;}catch(e){if(e.status&&e.status<500)pending=null;throw e;}}
 const unsupported=async()=>{throw Error('R05 dùng ledger contract riêng');};
 return {mode:'r05',environment:client.mode,uid,canCustody:initial.canCustody,snapshot,execute,listAccounts:unsupported,listFunds:unsupported,listBills:unsupported,listTransactions:unsupported,getMonthlySummary:unsupported,addTransaction:unsupported};
}
