// Integration test: synthetic isolated Firestore Emulator project only. Never targets Cloud.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import {doc,collection,query,where,getDoc,getDocs,setDoc,updateDoc,writeBatch,serverTimestamp,deleteDoc} from 'firebase/firestore';
if(!/^(127\.0\.0\.1|localhost|\[::1\]):[0-9]+$/.test(process.env.FIRESTORE_EMULATOR_HOST??''))throw Error('Run through local firebase emulators:exec.');
const projectId='demo-finance-live';
const env=await initializeTestEnvironment({projectId,firestore:{rules:readFileSync(new URL('../../firebase/firestore.rules',import.meta.url),'utf8')}});
try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async c=>{for(const [u,active] of [['A',true],['B',true],['X',false]])await setDoc(doc(c.firestore(),'members',u),{active});});
 const A=env.authenticatedContext('A').firestore(),B=env.authenticatedContext('B').firestore(),X=env.authenticatedContext('X').firestore(),N=env.unauthenticatedContext().firestore();
 const account=(owner,scope)=>({owner,scope,name:'test',kind:'cash',opening_balance:100000,balance:100000,last_entry:'',created_at:serverTimestamp()});
 const a=(db,id)=>doc(db,'finance_accounts',id),t=(db,id)=>doc(db,'finance_transactions',id),s=(db,id)=>doc(db,'finance_shared_entries',id);
 await assertSucceeds(setDoc(a(A,'a'),account('A','personal')));await assertSucceeds(setDoc(a(A,'common'),account('A','shared')));
 await assertFails(setDoc(a(B,'spoof'),account('A','personal')));await assertFails(getDoc(a(B,'a')));await assertFails(getDoc(a(X,'common')));await assertFails(getDoc(a(N,'common')));await assertSucceeds(getDoc(a(B,'common')));
 await assertFails(getDocs(collection(B,'finance_accounts')));await assertSucceeds(getDocs(query(collection(A,'finance_accounts'),where('scope','==','personal'),where('owner','==','A'))));await assertSucceeds(getDocs(query(collection(B,'finance_accounts'),where('scope','==','shared'))));
 await assertFails(updateDoc(a(A,'a'),{balance:999999}));await assertFails(updateDoc(a(B,'common'),{name:'not mine'}));
 const entry=(owner,scope,visibility,account_id,amount=45000)=>({owner,scope,visibility,account_id,amount,type:'expense',category:'coffee',date:'2026-12-11',month:'2026-12',note:'demo',created_at:serverTimestamp()});
 async function post(db,id,record,balance,projection){const batch=writeBatch(db);batch.update(a(db,record.account_id),{balance,last_entry:id});batch.set(t(db,id),record);if(projection){const {scope,visibility,account_id,...p}=record;batch.set(s(db,id),p);}return batch.commit();}
 await assertFails(setDoc(t(A,'unlinked'),entry('A','personal','private','a')));
 await assertFails(post(A,'wrongdelta',entry('A','personal','private','a'),56000,false));
 await assertFails(post(A,'overspend',entry('A','personal','private','a',100001),-1,false));
 await assertSucceeds(post(A,'private',entry('A','personal','private','a'),55000,false));
 await assertFails(getDoc(t(B,'private')));
 assert.equal((await getDoc(s(B,'private'))).exists(),false);
 await assertFails(post(A,'missingprojection',entry('A','personal','shared','a',10000),45000,false));
 await assertSucceeds(post(A,'sharedprivate',entry('A','personal','shared','a',10000),45000,true));
 await assertFails(getDoc(t(B,'sharedprivate')));const p=await assertSucceeds(getDoc(s(B,'sharedprivate')));assert.equal(p.data().amount,10000);assert.ok(!('account_id' in p.data()));
 await assertFails(post(B,'steal',entry('B','personal','private','a',1000),44000,false));
 await assertFails(post(B,'hiddencommon',entry('B','shared','private','common'),55000,false));
 await assertSucceeds(post(B,'commonexpense',entry('B','shared','shared','common'),55000,false));await assertSucceeds(getDoc(t(A,'commonexpense')));
 await assertFails(deleteDoc(t(A,'private')));await assertFails(updateDoc(t(A,'private'),{amount:1}));
 await assertFails(setDoc(s(B,'forged'),{owner:'B',amount:1}));
 await assertSucceeds(getDocs(query(collection(B,'finance_transactions'),where('scope','==','shared'))));await assertSucceeds(getDocs(collection(B,'finance_shared_entries')));
 await assertFails(getDocs(collection(X,'finance_shared_entries')));
 async function remove(db,id,accountId,balance,projection=false){const batch=writeBatch(db);batch.update(a(db,accountId),{balance,last_entry:id});batch.delete(t(db,id));if(projection)batch.delete(s(db,id));return batch.commit();}
 await assertFails(remove(A,'commonexpense','common',100000));
 await assertFails(remove(A,'private','a',90001));
 await assertFails(remove(A,'sharedprivate','a',55000));
 await assertFails(deleteDoc(s(A,'sharedprivate')));
 await assertFails(deleteDoc(s(B,'sharedprivate')));
 await assertSucceeds(remove(A,'sharedprivate','a',55000,true));
 assert.equal((await getDoc(s(B,'sharedprivate'))).exists(),false);
 await assertSucceeds(remove(A,'private','a',100000));
 assert.equal((await getDoc(a(A,'a'))).data().balance,100000);
 await assertFails(remove(A,'private','a',145000));
 await assertSucceeds(remove(B,'commonexpense','common',100000));
 assert.equal((await getDoc(a(A,'common'))).data().balance,100000);
 const income={...entry('A','personal','private','a',50000),type:'income',category:'salary'};
 await assertSucceeds(post(A,'income',income,150000,false));
 await assertSucceeds(post(A,'spend',entry('A','personal','private','a',120000),30000,false));
 await assertFails(remove(A,'income','a',-20000));
 await assertSucceeds(remove(A,'spend','a',150000));
 await assertSucceeds(remove(A,'income','a',100000));

 console.log('PASS: membership, query isolation, owner spoof, atomic ledger, no overdraft, projection privacy, atomic deletion and balance reversal.');
}finally{await env.cleanup();}
