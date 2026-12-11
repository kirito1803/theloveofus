import {emptyPrivate,emptyShared,transition} from '../lib/finance-r04-model.js';
export async function createR04DataSource(){
 const client=await (await import('../lib/firebase-client.js')).getFirebaseClient();
 if(client.mode!=='emulator'||client.projectId!=='demo-theloveofus')throw Error('R04 chỉ được chạy trên Emulator demo-theloveofus');
 const uid=client.auth.currentUser?.uid;if(!uid)throw Error('Cần đăng nhập');
 const {doc,getDocFromServer,runTransaction}=await import('https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js');
 const mine=doc(client.db,'finance_r04_private',uid),common=doc(client.db,'finance_r04_shared','main');
 const session=()=>{if(client.auth.currentUser?.uid!==uid)throw Error('Phiên đã thay đổi');};
 const read=(a,b)=>({privateState:a.exists()?a.data():emptyPrivate(uid),sharedState:b.exists()?b.data():emptyShared()});
 async function snapshot(){session();const [a,b]=await Promise.all([getDocFromServer(mine),getDocFromServer(common)]);return read(a,b);}
 async function execute(cmd){session();const input={...cmd,id:cmd.id??crypto.randomUUID()};return runTransaction(client.db,async tx=>{session();const a=await tx.get(mine),b=await tx.get(common),old=read(a,b),next=transition(old.privateState,old.sharedState,uid,input);if(JSON.stringify(next.privateState)!==JSON.stringify(old.privateState))tx.set(mine,next.privateState);if(JSON.stringify(next.sharedState)!==JSON.stringify(old.sharedState))tx.set(common,next.sharedState);return input.id;});}
 const unsupported=async()=>{throw Error('R04 dùng ledger contract riêng; không dùng API R03');};
 return {mode:'r04',uid,snapshot,execute,listAccounts:unsupported,listFunds:unsupported,listBills:unsupported,listTransactions:unsupported,getMonthlySummary:unsupported,addTransaction:unsupported};
}
