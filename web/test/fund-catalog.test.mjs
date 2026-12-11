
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
