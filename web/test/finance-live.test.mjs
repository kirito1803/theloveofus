import test from 'node:test';import assert from 'node:assert/strict';import {prepareEntry,prepareDeletion,createLiveFinanceDataSource} from '../src/data/finance-live.js';
const cats={expense:[{id:'coffee'}],income:[{id:'salary'}]};const account={owner:'A',scope:'personal',balance:100000};const input={account_id:'a',amount:45000,type:'expense',category:'coffee',date:'2026-12-11',visibility:'private',note:'test'};
test('private entry changes balance without projection',()=>{const r=prepareEntry(input,account,'A',cats,0);assert.equal(r.balance,55000);assert.equal(r.projection,null);});
test('shared private-wallet entry excludes account id and balance',()=>{const r=prepareEntry({...input,visibility:'shared'},account,'A',cats,0);assert.equal(r.projection.amount,45000);assert.ok(!('account_id' in r.projection));assert.ok(!('balance' in r.projection));});
test('reject non-owner, overdraft, private shared-wallet, invalid dates and categories',()=>{for(const [i,a,u] of [[input,account,'B'],[{...input,amount:100001},account,'A'],[input,{...account,scope:'shared'},'A'],[{...input,date:'2026-02-30'},account,'A'],[{...input,category:'bad'},account,'A']])assert.throws(()=>prepareEntry(i,a,u,cats,0));});
test('wrong project and anonymous rejected before SDK initialization',async()=>{await assert.rejects(()=>createLiveFinanceDataSource({}, {client:{mode:'cloud',projectId:'other'}}));await assert.rejects(()=>createLiveFinanceDataSource({}, {client:{mode:'cloud',projectId:'theloveofus-6b8e1',auth:{currentUser:null}}}));});
test('empty live dashboard renders with real-data label and no role switch',async()=>{const {renderFinanceLive}=await import('../src/pages/finance-live.js');const el={innerHTML:''};const config={userDefaults:{timezone:'Asia/Ho_Chi_Minh'},app:{finance:{upcoming_bill_window_days:30}},categories:cats};await renderFinanceLive({el,config,data:{uid:'A',environment:'cloud',view:async()=>({accounts:[],funds:[],bills:[],transactions:[],summary:{total_income:0,total_expense:0,by_category:{}},totals:{spendable:0,total:0,reserved:0,upcoming:[]}})}});assert.match(el.innerHTML,/FIRESTORE CLOUD/);assert.match(el.innerHTML,/Chưa có dữ liệu/);assert.doesNotMatch(el.innerHTML,/Thử vai/);});

test('delete expense and income reverse balance; shared projection is flagged',()=>{
 const expense=prepareEntry({...input,visibility:'shared'},account,'A',cats,0);
 assert.deepEqual(prepareDeletion(expense.entry,{...account,balance:expense.balance},'A'),{balance:100000,projection:true});
 const income=prepareEntry({...input,type:'income',category:'salary'},account,'A',cats,0);
 assert.deepEqual(prepareDeletion(income.entry,{...account,balance:income.balance},'A'),{balance:100000,projection:false});
 assert.throws(()=>prepareDeletion(income.entry,{...account,balance:1000},'A'));
 assert.throws(()=>prepareDeletion(expense.entry,{...account,balance:expense.balance},'B'));
});
test('delete provider atomically updates account and deletes original plus projection',async()=>{
 const calls=[];const entry=prepareEntry({...input,visibility:'shared'},account,'A',cats,0).entry;
 const sdk={doc:(_,c,id)=>c+'/'+id,runTransaction:async(_,fn)=>fn({get:async r=>({exists:()=>true,data:()=>r.startsWith('finance_transactions/')?entry:{...account,balance:55000}}),update:(...a)=>calls.push(['update',...a]),delete:r=>calls.push(['delete',r])})};
 const ds=await createLiveFinanceDataSource({categories:cats},{client:{mode:'cloud',projectId:'theloveofus-6b8e1',auth:{currentUser:{uid:'A'}},db:{}},sdk});
 await ds.deleteTransaction('t1');assert.deepEqual(calls,[['update','finance_accounts/a',{balance:100000,last_entry:'t1'}],['delete','finance_transactions/t1'],['delete','finance_shared_entries/t1']]);
});
test('delete UI shows delete for own transaction only',async()=>{
 const {renderFinanceLive}=await import('../src/pages/finance-live.js');const el={innerHTML:''};const config={userDefaults:{timezone:'Asia/Ho_Chi_Minh'},app:{finance:{upcoming_bill_window_days:30}},categories:cats};
 const transactions=[{...input,owner:'A',id:'own'},{...input,owner:'B',id:'partner'}];
 await renderFinanceLive({el,config,data:{uid:'A',environment:'cloud',view:async()=>({accounts:[],funds:[],bills:[],transactions,summary:{total_income:0,total_expense:90000,by_category:{}},totals:{spendable:0,total:0,reserved:0,upcoming:[]}})}});
 assert.match(el.innerHTML,/data-action="delete-tx" data-id="own"/);assert.doesNotMatch(el.innerHTML,/data-action="delete-tx" data-id="partner"/);
});
