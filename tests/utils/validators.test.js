import { assert } from '../run-tests.js';
import { validateCoordinates } from '../../js/utils/validators.js';

export async function testValidateCoordinatesRejectsMalformedNumericStrings() {
    const result = validateCoordinates('40oops', '-73oops');

    assert(result.valid === false, 'Malformed coordinate strings must be rejected');
}

import { validatePlanDate, getPlanDateRange } from '../../js/utils/validators.js';

const FIXED_NOW = new Date(2026, 8, 10, 12, 0, 0); // 10 Sep 2026, local

export async function testPlanDateRangeIsTodayThroughFifteenDaysAhead() {
    const range = getPlanDateRange(FIXED_NOW);
    assert(range.min === '2026-09-10', `Unexpected min ${range.min}`);
    assert(range.max === '2026-09-25', `Unexpected max ${range.max}`);
}

export async function testValidatePlanDateEmptyAndTodayMeanCurrentConditions() {
    assert(validatePlanDate('', FIXED_NOW).date === null && validatePlanDate('', FIXED_NOW).valid, 'Empty is valid, null date');
    assert(validatePlanDate(null, FIXED_NOW).date === null, 'null is null date');
    const today = validatePlanDate('2026-09-10', FIXED_NOW);
    assert(today.valid && today.date === null, 'Today maps to null (current conditions)');
}

export async function testValidatePlanDateAcceptsFutureAndClampsBeyondHorizon() {
    const tomorrow = validatePlanDate('2026-09-11', FIXED_NOW);
    assert(tomorrow.valid && tomorrow.date === '2026-09-11', 'Tomorrow is accepted as-is');
    const far = validatePlanDate('2027-01-01', FIXED_NOW);
    assert(far.valid && far.date === '2026-09-25' && far.clamped === true, 'Far dates clamp to the horizon');
}

export async function testValidatePlanDateRejectsPastAndMalformed() {
    assert(validatePlanDate('2026-09-09', FIXED_NOW).valid === false, 'Past date invalid');
    assert(validatePlanDate('not-a-date', FIXED_NOW).valid === false, 'Garbage invalid');
    assert(validatePlanDate('2026-02-31', FIXED_NOW).valid === false, 'Impossible calendar date invalid');
    assert(validatePlanDate('2026-09-11" ]', FIXED_NOW).valid === false, 'Injection-style value invalid');
}
