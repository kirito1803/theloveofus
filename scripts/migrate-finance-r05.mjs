
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const ROOT = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)), '..'
);

const SOURCES = [
    'finance_accounts',
    'finance_transactions',
    'finance_shared_entries',
    'finance_funds',
    'finance_bills'
];

const FUNDS = [
    'home', 'food', 'date', 'household', 'health'
];

const MARKER = 'finance_migrations/r031_v1';

const fail = (v, m) => {
    if (!v) throw Error(m);
};

const int = (v, min = 0) => {
    fail(
        Number.isSafeInteger(v) && v >= min,
        'Invalid VND integer or negative balance'
    );
    return v;
};

const add = (a, b) => int(a + b);

const idOK = x =>
    typeof x === 'string' &&
    /^[A-Za-z0-9_-]{1,100}$/.test(x) &&
    !['__proto__', 'constructor', 'prototype'].includes(x);

const dayOK = x =>
    typeof x === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(x) &&
    Number.isFinite(Date.parse(x)) &&
    new Date(x).toISOString().slice(0, 10) === x;

const monthOK = x =>
    typeof x === 'string' &&
    /^\d{4}-(0[1-9]|1[0-2])$/.test(x);

function canonical(x) {
    if (x === null || typeof x !== 'object') return x;

    if (typeof x.toJSON === 'function') {
        return canonical(x.toJSON());
    }

    if (Array.isArray(x)) return x.map(canonical);

    return Object.fromEntries(
        Object.keys(x).sort().map(
            k => [k, canonical(x[k])]
        )
    );
}

const hash = x =>
    createHash('sha256')
        .update(JSON.stringify(canonical(x)))
        .digest('hex');

const eq = (a, b) => hash(a) === hash(b);

const eid = (kind, id) =>
    'm031_' + kind + '_' +
    createHash('sha256')
        .update(id)
        .digest('hex')
        .slice(0, 40);

const emptyP = uid => ({
    owner: uid,
    accounts: {},
    events: [],
    custody: ''
});

const emptyS = () => ({
    custodian: '',
    members: [],
    buckets: {},
    contributions: {},
    claims: {},
    events: []
});

const sorted = rows =>
    [...rows].sort((a, b) => a.id.localeCompare(b.id));

function timestampDay(ts) {
    fail(
        ts && typeof ts.toDate === 'function',
        'Missing Firestore created_at timestamp'
    );

    const d = ts.toDate();

    fail(
        Number.isFinite(d.getTime()),
        'Invalid timestamp'
    );

    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).format(d);
}

// =====================================================
// MIGRATION MODEL
// =====================================================

function build(src, cfg, plan, categories, maxBytes) {
    const { members, custodian } = cfg;

    fail(
        Array.isArray(members) &&
        members.length === 2 &&
        new Set(members).size === 2 &&
        members.every(idOK) &&
        members.includes(custodian),
        'Invalid .local/finance-r05.json'
    );

    const p = Object.fromEntries(
        members.map(u => [u, emptyP(u)])
    );

    const s = emptyS();
    s.members = [...members];

    const [
        accounts,
        txs,
        projections,
        funds,
        bills
    ] = SOURCES.map(k => sorted(src[k] ?? []));

    const blockers = [];

    const stats = {
        accounts: accounts.length,
        transactions: txs.length,
        projections: projections.length,
        funds: funds.length,
        bills: bills.length,
        sharedAccounts: 0,
        sharedTransactions: 0,
        personalAccounts: 0,
        personalTransactions: 0
    };

    const am = new Map();
    const pm = new Map(
        projections.map(r => [r.id, r.data])
    );

    const seen = new Set();
    const balances = new Map();
    const months = {};

    // -------------------------------------------------
    // 1. Accounts
    // -------------------------------------------------

    for (const { id, data: a } of accounts) {
        fail(
            idOK(id) &&
            !am.has(id) &&
            members.includes(a.owner) &&
            ['personal', 'shared'].includes(a.scope),
            'Unexpected legacy account / owner'
        );

        fail(
            typeof a.name === 'string' &&
            a.name.length > 0 &&
            a.name.length <= 120 &&
            ['cash', 'bank', 'ewallet'].includes(a.kind),
            'Invalid account metadata'
        );

        int(a.opening_balance);
        int(a.balance);

        am.set(id, a);
        balances.set(id, a.opening_balance);

        if (a.scope === 'shared') {
            stats.sharedAccounts++;
            continue;
        }

        stats.personalAccounts++;

        const pp = p[a.owner];

        pp.accounts[id] = {
            name: a.name,
            kind: a.kind,
            opening: a.opening_balance,
            balance: a.balance
        };

        const d = timestampDay(a.created_at);

        fail(dayOK(d), 'Cannot determine creation date');

        pp.events.push({
            id: eid('opening', id),
            date: d,
            type: 'opening',
            amount: a.opening_balance,
            note: '',
            account: id
        });
    }

    // -------------------------------------------------
    // 2. Transactions
    // -------------------------------------------------

    for (const { id, data: t } of txs) {
        fail(
            idOK(id) && !seen.has(id),
            'Invalid / duplicate transaction ID'
        );

        seen.add(id);

        const a = am.get(t.account_id);

        fail(
            a &&
            a.scope === t.scope &&
            members.includes(t.owner) &&
            (a.scope === 'shared' || a.owner === t.owner),
            'Invalid legacy account link / owner'
        );

        fail(
            ['income', 'expense'].includes(t.type) &&
            ['private', 'shared'].includes(t.visibility) &&
            (a.scope !== 'shared' || t.visibility === 'shared'),
            'Invalid transaction type / visibility'
        );

        int(t.amount, 1);

        fail(
            dayOK(t.date) &&
            t.month === t.date.slice(0, 7) &&
            typeof t.note === 'string' &&
            t.note.length <= 500 &&
            typeof t.category === 'string' &&
            t.category.length > 0,
            'Invalid transaction date/category/note'
        );

        const current =
            balances.get(t.account_id) +
            (t.type === 'income' ? t.amount : -t.amount);

        fail(
            Number.isSafeInteger(current),
            'Legacy sum overflow'
        );

        balances.set(t.account_id, current);

        const projection = pm.get(id);

        if (a.scope === 'personal' && t.visibility === 'shared') {
            fail(
                projection &&
                [
                    'owner', 'type', 'amount',
                    'category', 'date', 'month',
                    'note', 'created_at'
                ].every(k => eq(projection[k], t[k])),
                'Missing/mismatched shared projection'
            );

            pm.delete(id);
        } else {
            fail(!projection, 'Unexpected legacy projection');
        }

        const ev = {
            id: eid('tx', id),
            date: t.date,
            type: t.type,
            amount: t.amount,
            note: t.note,
            account: t.account_id,
            category: t.category
        };

        if (a.scope === 'shared') {
            stats.sharedTransactions++;
            continue;
        }

        stats.personalTransactions++;

        p[t.owner].events.push(ev);

        const mk =
            t.owner + '|' + t.month + '|' + t.type;

        months[mk] = add(months[mk] ?? 0, t.amount);

        if (t.visibility === 'shared') {
            s.events.push({
                id: ev.id,
                date: t.date,
                type: 'personal_share',
                amount: t.amount,
                actor: t.owner,
                entryType: t.type,
                category: t.category,
                note: t.note
            });
        }

        if (!categories[t.type]?.some(c => c.id === t.category)) {
            blockers.push(
                'Historical category absent: ' + t.category
            );
        }
    }

    // -------------------------------------------------
    // 3. Source reconciliation
    // -------------------------------------------------

    fail(pm.size === 0, 'Orphan legacy shared projection');

    for (const [id, a] of am) {
        fail(
            balances.get(id) === a.balance,
            'Legacy balance mismatch: ' + id
        );
    }

    for (const r of [...funds, ...bills]) {
        fail(
            members.includes(r.data.owner) &&
            ['personal', 'shared'].includes(r.data.scope),
            'Unexpected legacy fund/bill owner/scope'
        );
    }

    if (
        (funds.length || bills.length || stats.sharedTransactions) &&
        plan?.acceptLegacyArchive !== true
    ) {
        blockers.push(
            'Legacy funds/bills/shared history require ' +
            'explicit acceptLegacyArchive:true'
        );
    }

    const oldShared = accounts
        .filter(r => r.data.scope === 'shared')
        .reduce((n, r) => add(n, r.data.balance), 0);

    let deduction = 0;
    let allocated = 0;
    let overlap = 0;

    // -------------------------------------------------
    // 4. Shared money cutover
    // -------------------------------------------------

    if (stats.sharedAccounts || plan?.shared) {
        const z = plan?.shared;

        if (!z) {
            blockers.push(
                'Shared account(s) require explicit cutover mapping'
            );
        } else {
            fail(
                dayOK(z.cutoverDate) &&
                Array.isArray(z.buckets) &&
                idOK(z.custodyAccount),
                'Invalid shared mapping'
            );

            fail(
                z.confirmedNoOutstandingClaims === true,
                'Outstanding claims must be reconciled first'
            );

            const a = p[custodian].accounts[z.custodyAccount];

            fail(
                a?.kind === 'bank',
                'Custody wallet must be a personal bank account'
            );

            deduction = int(z.personalDeduction ?? 0);

            fail(
                deduction <= a.balance,
                'Deduction exceeds personal balance'
            );

            const expected = int(z.confirmedSharedCash);

            overlap = int(z.legacyOverlap ?? 0);

            fail(
                overlap <= oldShared &&
                overlap <= deduction,
                'Invalid shared/personal overlap'
            );

            fail(
                expected === add(oldShared, deduction) - overlap,
                'Shared cash does not reconcile'
            );

            if (deduction) {
                a.balance -= deduction;

                p[custodian].events.push({
                    id: eid('split', z.custodyAccount),
                    date: z.cutoverDate,
                    type: 'migration_custody_split',
                    amount: deduction,
                    note: 'R03.1 cutover: separate shared cash',
                    account: z.custodyAccount
                });
            }

            p[custodian].custody = z.custodyAccount;
            s.custodian = custodian;

            for (const b of z.buckets) {
                fail(
                    monthOK(b.period) &&
                    FUNDS.includes(b.fund),
                    'Invalid R05 bucket'
                );

                const k = b.period + '_' + b.fund;

                fail(
                    !Object.hasOwn(s.buckets, k),
                    'Duplicate bucket'
                );

                const cash = int(b.cash);
                const target = int(b.target);

                allocated = add(allocated, cash);

                s.buckets[k] = {
                    period: b.period,
                    fund: b.fund,
                    target,
                    cash,
                    paid: {},
                    carry: cash
                };

                s.events.push({
                    id: eid('plan', k),
                    date: z.cutoverDate,
                    type: 'plan',
                    amount: target,
                    actor: custodian,
                    bucket: k
                });

                if (cash) {
                    s.events.push({
                        id: eid('shared', k),
                        date: z.cutoverDate,
                        type: 'opening_shared',
                        amount: cash,
                        actor: custodian,
                        bucket: k,
                        note: 'R03.1 cutover snapshot'
                    });
                }
            }

            fail(
                allocated === expected,
                'Allocated cash != confirmed shared cash'
            );
        }
    }

    // -------------------------------------------------
    // 5. Monthly and per-account reconciliation
    // -------------------------------------------------

    for (const pp of Object.values(p)) {
        pp.events.sort(
            (a, b) =>
                a.date.localeCompare(b.date) ||
                a.id.localeCompare(b.id)
        );

        const check = {};

        for (const e of pp.events) {
            if (['income', 'expense'].includes(e.type)) {
                const k =
                    pp.owner + '|' +
                    e.date.slice(0, 7) + '|' +
                    e.type;

                check[k] = add(check[k] ?? 0, e.amount);
            }
        }

        for (const [k, v] of Object.entries(months)) {
            if (k.startsWith(pp.owner + '|')) {
                fail(check[k] === v, 'Monthly totals mismatch');
            }
        }
    }

    s.events.sort(
        (a, b) =>
            a.date.localeCompare(b.date) ||
            a.id.localeCompare(b.id)
    );

    const oldPersonal = accounts
        .filter(r => r.data.scope === 'personal')
        .reduce((n, r) => add(n, r.data.balance), 0);

    const newPersonal = Object.values(p)
        .flatMap(v => Object.values(v.accounts))
        .reduce((n, a) => add(n, a.balance), 0);

    fail(
        newPersonal === oldPersonal - deduction,
        'Personal balance mismatch'
    );

    if (!blockers.length) {
        fail(
            add(newPersonal, allocated) ===
            add(oldPersonal, oldShared) - overlap,
            'Combined balance mismatch'
        );
    }

    for (const pp of Object.values(p)) {
        for (const [id, a] of Object.entries(pp.accounts)) {
            const es = pp.events.filter(e => e.account === id);

            const net = es.reduce((n, e) => {
                if (['opening', 'income'].includes(e.type)) {
                    return n + e.amount;
                }

                if (
                    ['expense', 'migration_custody_split']
                        .includes(e.type)
                ) {
                    return n - e.amount;
                }

                return n;
            }, 0);

            fail(
                Number.isSafeInteger(net) &&
                net === a.balance,
                'Destination account does not reconcile'
            );
        }
    }

    for (const state of [...Object.values(p), s]) {
        fail(
            Buffer.byteLength(JSON.stringify(state)) <= maxBytes,
            'R05 document exceeds configured size limit'
        );
    }

    return {
        p,
        s,
        stats,
        blockers: [...new Set(blockers)],
        totals: {
            oldPersonal,
            oldShared,
            newPersonal,
            allocated,
            deduction,
            overlap,
            oldCombined: add(oldPersonal, oldShared),
            newCombined: add(newPersonal, allocated)
        },
        months
    };
}

// =====================================================
// SELF TEST
// =====================================================

function selfTest() {
    const a = 'userA';
    const b = 'userB';

    const cfg = {
        members: [a, b],
        custodian: b
    };

    const ts = {
        toDate: () => new Date('2026-12-01T03:00:00Z'),
        toJSON: () => ({
            seconds: 1,
            nanoseconds: 0
        })
    };

    const src = Object.fromEntries(
        SOURCES.map(k => [k, []])
    );

    src.finance_accounts = [
        {
            id: 'wallet',
            data: {
                owner: a,
                scope: 'personal',
                name: 'Wallet',
                kind: 'cash',
                opening_balance: 100,
                balance: 120,
                created_at: ts
            }
        },
        {
            id: 'bank',
            data: {
                owner: b,
                scope: 'personal',
                name: 'Bank',
                kind: 'bank',
                opening_balance: 1000,
                balance: 1000,
                created_at: ts
            }
        }
    ];

    const tx = {
        owner: a,
        scope: 'personal',
        visibility: 'shared',
        account_id: 'wallet',
        type: 'income',
        amount: 20,
        category: 'salary',
        date: '2026-12-02',
        month: '2026-12',
        note: '',
        created_at: ts
    };

    src.finance_transactions = [
        { id: 'tx', data: tx }
    ];

    const {
        scope,
        visibility,
        account_id,
        ...projection
    } = tx;

    src.finance_shared_entries = [
        { id: 'tx', data: projection }
    ];

    const cat = {
        income: [{ id: 'salary' }],
        expense: []
    };

    const run = (plan = {}) =>
        build(src, cfg, plan, cat, 450000);

    let r = run();

    assert.equal(r.blockers.length, 0);
    assert.equal(r.p[a].accounts.wallet.balance, 120);
    assert.equal(r.s.events[0].type, 'personal_share');
    assert.equal(r.p[a].events.length, 2);
    assert.deepEqual(run(), r);

    src.finance_shared_entries = [];
    assert.throws(run, /projection/);

    src.finance_shared_entries = [
        { id: 'tx', data: projection }
    ];

    src.finance_accounts[0].data.balance = 121;
    assert.throws(run, /mismatch/);

    src.finance_accounts[0].data.balance = 120;

    src.finance_accounts.push({
        id: 'common',
        data: {
            owner: b,
            scope: 'shared',
            name: 'Common',
            kind: 'bank',
            opening_balance: 300,
            balance: 300,
            created_at: ts
        }
    });

    assert.ok(run().blockers.length);

    const plan = {
        shared: {
            cutoverDate: '2026-12-11',
            custodyAccount: 'bank',
            confirmedNoOutstandingClaims: true,
            confirmedSharedCash: 300,
            personalDeduction: 300,
            legacyOverlap: 300,
            buckets: [
                {
                    period: '2026-12',
                    fund: 'food',
                    target: 500,
                    cash: 300
                }
            ]
        }
    };

    r = run(plan);

    assert.equal(r.p[b].accounts.bank.balance, 700);
    assert.equal(r.s.buckets['2026-12_food'].cash, 300);
    assert.equal(r.blockers.length, 0);

    src.finance_bills.push({
        id: 'bill',
        data: {
            owner: b,
            scope: 'personal'
        }
    });

    assert.ok(run(plan).blockers.length);

    assert.equal(
        run({
            ...plan,
            acceptLegacyArchive: true
        }).blockers.length,
        0
    );

    assert.throws(
        () => build(src, cfg, plan, cat, 10),
        /size limit/
    );

    console.log(
        'PASS: personal history, projection, reconciliation, ' +
        'deterministic mapping, shared mapping, archive gate, size limit'
    );
}

// =====================================================
// FIREBASE ADMIN MIGRATION
// =====================================================

async function main() {
    const args = process.argv.slice(2);

    if (args.length === 1 && args[0] === '--self-test') {
        selfTest();
        return;
    }

    const emu = args.includes('--emulator');
    const cloud = args.includes('--cloud');
    const apply = args.includes('--apply');
    const verify = args.includes('--verify');

    const tokenArg = args.find(
        x => x.startsWith('--confirm=')
    );

    fail(
        emu !== cloud &&
        !(apply && verify) &&
        args.every(
            x => [
                '--emulator',
                '--cloud',
                '--apply',
                '--verify',
                '--dry-run'
            ].includes(x) || x.startsWith('--confirm=')
        ) &&
        !(args.includes('--dry-run') && (apply || verify)),
        'Usage: --cloud|--emulator ' +
        '[--dry-run|--apply --confirm=HASH|--verify]'
    );

    const projectId = emu
        ? 'demo-theloveofus'
        : 'theloveofus-6b8e1';

    const env = emu ? 'emulator' : 'cloud';

    const read = p =>
        JSON.parse(
            fs.readFileSync(path.join(ROOT, p), 'utf8')
        );

    const cfg = read('.local/finance-r05.json')[env];

    const policy =
        read('config/app.config.json').finance.r05;

    const categories = read('config/categories.json');

    fail(
        Number.isSafeInteger(policy?.max_state_bytes) &&
        policy.max_state_bytes > 0 &&
        policy.max_state_bytes <= 450000,
        'Unexpected R05 policy'
    );

    fail(
        cfg &&
        Array.isArray(cfg.members) &&
        cfg.members.length === 2 &&
        new Set(cfg.members).size === 2 &&
        cfg.members.every(idOK) &&
        cfg.members.includes(cfg.custodian),
        'Invalid members configuration'
    );

    const planPath = path.join(
        ROOT, '.local', 'finance-migration-plan.json'
    );

    const allPlans = fs.existsSync(planPath)
        ? JSON.parse(fs.readFileSync(planPath, 'utf8'))
        : {};

    const plan = allPlans[env] ?? {};

    // -------------------------------------------------
    // Firebase environment isolation
    // -------------------------------------------------

    if (emu) {
        process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
        process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';
    } else {
        fail(
            !process.env.FIRESTORE_EMULATOR_HOST &&
            !process.env.FIREBASE_AUTH_EMULATOR_HOST,
            'Cloud must not use emulator environment'
        );
    }

    const {
        initializeApp,
        cert,
        deleteApp
    } = await import('firebase-admin/app');

    const {
        getFirestore
    } = await import('firebase-admin/firestore');

    const {
        getAuth
    } = await import('firebase-admin/auth');

    let credential;

    if (cloud) {
        const f = process.env.GOOGLE_APPLICATION_CREDENTIALS;

        fail(
            f && fs.existsSync(f),
            'GOOGLE_APPLICATION_CREDENTIALS missing or invalid path'
        );

        const key = JSON.parse(
            fs.readFileSync(f, 'utf8')
        );

        fail(
            key.type === 'service_account' &&
            key.project_id === projectId,
            'Wrong Cloud credential project'
        );

        credential = cert(key);
    }

    const app = initializeApp({
        projectId,
        ...(credential ? { credential } : {})
    });

    try {
        const db = getFirestore(app);
        const auth = getAuth(app);

        for (const uid of cfg.members) {
            const user = await auth.getUser(uid);

            fail(
                !user.disabled,
                'Configured Firebase user disabled'
            );
        }

        const refs = [
            ...cfg.members.map(
                u => db.doc('finance_private/' + u)
            ),
            db.doc('finance_shared/main')
        ];

        const marker = db.doc(MARKER);

        const members = cfg.members.map(
            u => db.doc('members/' + u)
        );

        // ---------------------------------------------
        // Consistent snapshot
        // ---------------------------------------------

        async function snapshot(t) {
            const src = {};

            for (const c of SOURCES) {
                const q = await t.get(db.collection(c));

                src[c] = sorted(
                    q.docs.map(d => ({
                        id: d.id,
                        data: d.data()
                    }))
                );
            }

            const docs = await t.getAll(
                ...refs,
                marker,
                ...members
            );

            fail(
                docs.slice(4).every(
                    d => d.exists && d.data().active === true
                ),
                'Inactive R05 member'
            );

            const dest = docs
                .slice(0, 3)
                .map(d => d.exists ? d.data() : null);

            const mark = docs[3].exists
                ? docs[3].data()
                : null;

            const commandCount = (
                await Promise.all(
                    cfg.members.map(
                        u => t.get(
                            db.collection('finance_commands')
                                .doc(u)
                                .collection('entries')
                                .limit(1)
                        )
                    )
                )
            ).reduce((n, q) => n + q.size, 0);

            return {
                src,
                dest,
                mark,
                commandCount
            };
        }

        const before = await db.runTransaction(
            snapshot,
            { readOnly: true }
        );

        // ---------------------------------------------
        // Verify previously migrated data
        // ---------------------------------------------

        if (before.mark) {
            if (verify) {
                fail(
                    before.mark.projectId === projectId &&
                    before.mark.sourceHash === hash(before.src),
                    'Legacy source changed after migration'
                );

                fail(
                    before.mark.destinationHash === hash(before.dest),
                    'Destination changed since migration'
                );

                console.log(
                    'VERIFY PASS — source and all 3 R05 ' +
                    'documents match committed migration'
                );

                return;
            }

            throw Error(
                'Migration marker exists. No second import. ' +
                'Use --verify before new R05 writes.'
            );
        }

        fail(
            !verify,
            'No migration marker: nothing committed'
        );

        // ---------------------------------------------
        // Build migration plan
        // ---------------------------------------------

        const result = build(
            before.src,
            cfg,
            plan,
            categories,
            policy.max_state_bytes
        );

        const dest = [
            ...cfg.members.map(u => result.p[u]),
            result.s
        ];

        // Never overwrite an existing R05 ledger.

        const pristine = before.dest.every(
            (v, i) =>
                v === null ||
                eq(
                    v,
                    i < 2
                        ? emptyP(cfg.members[i])
                        : emptyS()
                )
        );

        if (!pristine || before.commandCount) {
            result.blockers.push(
                'R05 already contains data or command receipts. ' +
                'Manual reconciliation required.'
            );
        }

        const digest = hash({
            projectId,
            cfg,
            plan,
            source: before.src,
            destination: before.dest,
            commandCount: before.commandCount,
            output: dest
        });

        // ---------------------------------------------
        // Private local backup
        // ---------------------------------------------

        const local = path.join(
            ROOT,
            '.local',
            'finance-migration-backups'
        );

        fs.mkdirSync(local, { recursive: true });

        const dir = fs.mkdtempSync(
            path.join(local, projectId + '-')
        );

        const write = (name, obj) =>
            fs.writeFileSync(
                path.join(dir, name),
                JSON.stringify(canonical(obj), null, 2),
                {
                    flag: 'wx',
                    mode: 0o600
                }
            );

        write('source.json', before.src);
        write('destination-before.json', before.dest);
        write('destination-planned.json', dest);

        write('report.json', {
            projectId,
            digest,
            stats: result.stats,
            blockers: result.blockers,
            totals: result.totals,
            months: result.months,
            plan
        });

        console.log('Backup/report:', dir);
        console.log('Counts:', JSON.stringify(result.stats));
        console.log('Blockers:', JSON.stringify(result.blockers));
        console.log('Confirmation hash:', digest);

        // ---------------------------------------------
        // Dry-run is default
        // ---------------------------------------------

        if (!apply) {
            console.log(
                result.blockers.length
                    ? 'DRY RUN BLOCKED — zero cloud writes'
                    : 'DRY RUN READY — zero cloud writes'
            );

            return;
        }

        fail(
            !result.blockers.length,
            'Migration blocked'
        );

        fail(
            tokenArg === '--confirm=' + digest,
            'Confirmation hash must match latest dry-run'
        );

        // ---------------------------------------------
        // Atomic migration
        // ---------------------------------------------

        await db.runTransaction(async t => {
            const now = await snapshot(t);

            fail(
                !now.mark && eq(now, before),
                'Source or destination changed; rerun dry-run'
            );

            for (let i = 0; i < refs.length; i++) {
                t.set(refs[i], dest[i]);
            }

            t.create(marker, {
                projectId,
                version: 1,
                sourceHash: hash(before.src),
                destinationHash: hash(dest),
                planHash: hash(plan),
                digest,
                committedAt: new Date().toISOString()
            });
        });

        // ---------------------------------------------
        // Post-commit verification
        // ---------------------------------------------

        const after = await db.runTransaction(
            snapshot,
            { readOnly: true }
        );

        fail(
            after.mark?.digest === digest &&
            eq(after.src, before.src) &&
            eq(after.dest, dest),
            'Post-commit verification failed; do not start R05'
        );

        console.log(
            'MIGRATION COMMITTED + VERIFIED — ' +
            'old collections retained; keep old clients closed.'
        );

    } finally {
        await deleteApp(app);
    }
}

main().catch(e => {
    console.error('BLOCKED:', e.message);
    process.exitCode = 1;
});
