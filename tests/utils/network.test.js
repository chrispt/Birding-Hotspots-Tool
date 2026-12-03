import { assert } from '../run-tests.js';
import { isNetworkError } from '../../js/utils/network.js';
import { EBirdAPI } from '../../js/api/ebird.js';
import { ErrorMessages, ErrorTypes } from '../../js/utils/constants.js';

export async function testIsNetworkErrorTreatsTypeErrorAsNetworkRegardlessOfMessage() {
    assert(isNetworkError(new TypeError('Load failed')) === true, 'Safari "Load failed" should be a network error');
    assert(isNetworkError(new TypeError('Failed to fetch')) === true, 'Chrome message should be a network error');
    assert(isNetworkError(new TypeError('NetworkError when attempting to fetch resource.')) === true, 'Firefox message should be a network error');
}

export async function testIsNetworkErrorIgnoresAbortAndOtherErrors() {
    const abort = new Error('The operation was aborted');
    abort.name = 'AbortError';
    assert(isNetworkError(abort) === false, 'AbortError is not a network error');
    assert(isNetworkError(new Error('eBird API error: 500 x')) === false, 'Plain API error is not a network error');
    assert(isNetworkError(null) === false, 'null is not a network error');
}

export async function testEBirdRetriesSafariLoadFailed() {
    let calls = 0;
    global.fetch = async () => {
        calls++;
        throw new TypeError('Load failed');
    };
    const api = new EBirdAPI('k');
    let thrown = null;
    try {
        await api.fetchWithAuth('/x', {}, 2);
    } catch (e) {
        thrown = e;
    }
    assert(calls === 2, `Expected a retry after "Load failed", fetch calls = ${calls}`);
    assert(thrown && thrown.message === ErrorMessages[ErrorTypes.NETWORK_ERROR], 'Expected the friendly network error');
}
