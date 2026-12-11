import test from 'node:test';
import assert from 'node:assert/strict';

import {
    assertDataSource
} from '../src/data/contract.js';

import {
    createDataSource
} from '../src/data/index.js';

test(
    'single ledger provider, no mock fallback',
    async () => {

        const ds = {
            snapshot: async () => ({}),
            execute: async () => {}
        };

        assert.equal(
            await createDataSource(
                {},
                async () => ds
            ),
            ds
        );

        await assert.rejects(
            () => createDataSource(
                {},
                async () => {
                    throw Error('offline');
                }
            ),
            /offline/
        );

        assert.throws(
            () => assertDataSource({
                snapshot() {}
            }),
            /execute/
        );
    }
);
