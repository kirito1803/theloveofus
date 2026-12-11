import {assertDataSource} from './contract.js';
import {createR05DataSource} from './finance-r05.js';

export async function createDataSource(
    config,
    factory = createR05DataSource
) {
    return assertDataSource(
        await factory(config)
    );
}
