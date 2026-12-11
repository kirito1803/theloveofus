
import test from 'node:test';
import assert from 'node:assert/strict';

import {
    emptyPrivate,
    emptyShared,
    fundCatalog,
    activeFundCatalog
} from '../src/lib/finance-ledger.js';

import {
    transitionR05
} from '../src/lib/finance-r05-model.js';

function setup(){

    const today='2026-12-11';

    const policy={
        members:['A','B'],
        custodian:'B',
        categories:{
            income:[],
            expense:[]
        },
        today
    };

    let p={
        A:emptyPrivate('A'),
        B:emptyPrivate('B')
    };

    let s=emptyShared();

    let i=0;

    const go=(actor,type,input={})=>{

        const r=transitionR05(
            p[actor],
            s,
            actor,
            {
                id:'test'+(++i),
                date:today,
                type,
                ...input
            },
            policy
        );

        p[actor]=r.privateState;

        s=JSON.parse(
            JSON.stringify(r.sharedState)
        );

        return s;
    };

    go('A','join');
    go('B','join');

    return {
        go,
        get state(){return s;}
    };
}

test('rename preserves ID, plan and notes',()=>{

    const t=setup();

    t.go('A','create_fund',{
        name:'Mua vàng'
    });

    const id=Object.keys(t.state.fundTypes)[0];

    t.go('A','plan',{
        fund:id,
        period:'2026-12',
        amount:5000000,
        note:'Tích lũy'
    });

    const old=structuredClone(
        t.state.buckets['2026-12_'+id]
    );

    t.go('B','rename_fund',{
        fund:id,
        name:'Tích lũy vàng'
    });

    assert.equal(
        fundCatalog(t.state)[id],
        'Tích lũy vàng'
    );

    assert.deepEqual(
        t.state.buckets['2026-12_'+id],
        old
    );

    assert.throws(
        ()=>t.go('A','rename_fund',{
            fund:id,
            name:'Dating'
        }),
        /đã tồn tại/
    );
});

test('copy is additive and preserves destination',()=>{

    const t=setup();

    t.go('A','plan',{
        fund:'home',
        period:'2026-12',
        amount:5000000
    });

    t.go('A','copy_plans',{
        period:'2026-12',
        toPeriod:'2027-01'
    });

    t.go('A','plan',{
        fund:'home',
        period:'2027-01',
        amount:6000000
    });

    t.go('A','create_fund',{
        name:'Mua vàng'
    });

    const id=Object.keys(t.state.fundTypes)[0];

    t.go('A','plan',{
        fund:id,
        period:'2026-12',
        amount:3000000,
        note:'Vàng'
    });

    t.go('B','copy_plans',{
        period:'2026-12',
        toPeriod:'2027-01'
    });

    assert.equal(
        t.state.buckets['2027-01_home'].target,
        6000000
    );

    const b=t.state.buckets['2027-01_'+id];

    assert.equal(b.target,3000000);
    assert.equal(b.cash,0);
    assert.equal(b.note,'Vàng');
    assert.deepEqual(b.paid,{});
});

test('archive retains history and excludes future copy',()=>{

    const t=setup();

    t.go('A','plan',{
        fund:'food',
        period:'2026-12',
        amount:3000000
    });

    assert.throws(
        ()=>t.go('A','delete_fund',{
            fund:'food'
        }),
        /lưu trữ/
    );

    t.go('A','archive_fund',{
        fund:'food'
    });

    assert.ok(
        Object.hasOwn(
            fundCatalog(t.state),
            'food'
        )
    );

    assert.ok(
        !Object.hasOwn(
            activeFundCatalog(t.state),
            'food'
        )
    );

    t.go('A','copy_plans',{
        period:'2026-12',
        toPeriod:'2027-01'
    });

    assert.ok(
        !t.state.buckets['2027-01_food']
    );

    assert.ok(
        t.state.buckets['2026-12_food']
    );

    assert.throws(
        ()=>t.go('A','plan',{
            fund:'food',
            period:'2027-01',
            amount:100000
        }),
        /lưu trữ/
    );

    t.go('B','restore_fund',{
        fund:'food'
    });

    assert.ok(
        Object.hasOwn(
            activeFundCatalog(t.state),
            'food'
        )
    );
});

test('archive blocks remaining cash',()=>{

    const t=setup();

    t.go('B','account',{
        name:'Ngân hàng',
        kind:'bank',
        amount:1000000
    });

    // In this fixture:
    // join A=test1, join B=test2, account=test3

    t.go('B','custody',{
        account:'test3'
    });

    t.go('B','plan',{
        fund:'food',
        period:'2026-12',
        amount:500000
    });

    t.go('B','contribute',{
        fund:'food',
        period:'2026-12',
        account:'test3',
        amount:100000
    });

    assert.throws(
        ()=>t.go('B','archive_fund',{
            fund:'food'
        }),
        /số dư/
    );

    assert.equal(
        t.state.buckets['2026-12_food'].cash,
        100000
    );
});

test('delete unused custom and default funds',()=>{

    const t=setup();

    t.go('A','create_fund',{
        name:'Du lịch'
    });

    const id=Object.keys(t.state.fundTypes)[0];

    t.go('A','delete_fund',{
        fund:id
    });

    t.go('B','delete_fund',{
        fund:'health'
    });

    assert.ok(
        !Object.hasOwn(
            fundCatalog(t.state),
            id
        )
    );

    assert.ok(
        !Object.hasOwn(
            fundCatalog(t.state),
            'health'
        )
    );

    assert.ok(
        !Object.hasOwn(
            activeFundCatalog(t.state),
            'health'
        )
    );
});

test('archived fund reserves its name and restores original ID',()=>{

    const t=setup();

    t.go('A','create_fund',{
        name:'Mua vàng'
    });

    const id=Object.keys(t.state.fundTypes)[0];

    t.go('A','plan',{
        fund:id,
        period:'2026-12',
        amount:5000000
    });

    t.go('A','archive_fund',{
        fund:id
    });

    // Cannot create another fund with the same name.

    assert.throws(
        ()=>t.go('B','create_fund',{
            name:'Mua vàng'
        }),
        /đã tồn tại/
    );

    // Restore and reuse original ID.

    t.go('B','restore_fund',{
        fund:id
    });

    assert.equal(
        activeFundCatalog(t.state)[id],
        'Mua vàng'
    );

    // Simulate a later budget period.

    t.go('B','plan',{
        fund:id,
        period:'2027-06',
        amount:10000000
    });

    assert.equal(
        t.state.buckets['2026-12_'+id].target,
        5000000
    );

    assert.equal(
        t.state.buckets['2027-06_'+id].target,
        10000000
    );

    assert.equal(
        t.state.buckets['2027-06_'+id].cash,
        0
    );
});

test('archive preserves already copied future plans',()=>{

    const t=setup();

    t.go('A','plan',{
        fund:'food',
        period:'2026-12',
        amount:3000000,
        note:'Ăn uống'
    });

    t.go('A','copy_plans',{
        period:'2026-12',
        toPeriod:'2027-01'
    });

    const old=structuredClone(
        t.state.buckets['2027-01_food']
    );

    t.go('A','archive_fund',{
        fund:'food'
    });

    assert.ok(
        !Object.hasOwn(
            activeFundCatalog(t.state),'food'
        )
    );

    assert.deepEqual(
        t.state.buckets['2027-01_food'],
        old
    );

    t.go('B','restore_fund',{
        fund:'food'
    });

    assert.deepEqual(
        t.state.buckets['2027-01_food'],
        old
    );
});

test('reducing target preserves contributed money',()=>{

    const t=setup();

    t.go('B','account',{
        name:'Ngân hàng',
        kind:'bank',
        amount:10000000
    });

    t.go('B','custody',{
        account:'test3'
    });

    t.go('A','plan',{
        fund:'food',
        period:'2026-12',
        amount:5000000,
        note:'Ngân sách ban đầu'
    });

    t.go('B','contribute',{
        fund:'food',
        period:'2026-12',
        account:'test3',
        amount:4000000
    });

    const before=structuredClone(
        t.state.buckets['2026-12_food']
    );

    const claimsBefore=structuredClone(
        t.state.claims
    );

    const contributionsBefore=structuredClone(
        t.state.contributions
    );

    t.go('A','plan',{
        fund:'food',
        period:'2026-12',
        amount:3000000
    });

    const after=t.state.buckets['2026-12_food'];

    assert.equal(after.target,3000000);
    assert.equal(after.cash,3000000);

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
    );
    assert.equal(after.carry,before.carry);
    assert.equal(after.note,before.note);

    assert.deepEqual(after.paid,before.paid);

    assert.deepEqual(
        t.state.claims,
        claimsBefore
    );

    assert.deepEqual(
        t.state.contributions,
        contributionsBefore
    );

    // A fund containing money cannot be archived.

    assert.throws(
        ()=>t.go('A','archive_fund',{
            fund:'food'
        }),
        /số dư/
    );
});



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
