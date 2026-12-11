// Finance ledger contract.
// Pages use snapshot/execute, never Admin credentials.

export const REQUIRED_METHODS = [
    'snapshot',
    'execute'
];

export function assertDataSource(ds) {

    const missing = REQUIRED_METHODS.filter(
        k => typeof ds?.[k] !== 'function'
    );

    if (missing.length) {
        throw Error(
            'Data source thiếu hàm: '
            + missing.join(', ')
        );
    }

    return ds;
}
