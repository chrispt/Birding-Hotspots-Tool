/**
 * Network error helpers
 */

/**
 * Decide whether an error thrown by fetch() is a transient network failure.
 * fetch() rejects with a TypeError on network failure, but the message is
 * browser-specific ("Failed to fetch", "NetworkError when attempting to fetch
 * resource", Safari's "Load failed"), so the error type is the reliable signal.
 * Aborts are never treated as network errors.
 * @param {Error} error
 * @returns {boolean}
 */
export function isNetworkError(error) {
    if (!error || error.name === 'AbortError') return false;
    if (error instanceof TypeError) return true;
    const message = String(error.message || '').toLowerCase();
    return message.includes('fetch') || message.includes('network');
}
