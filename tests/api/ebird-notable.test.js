import { assert } from '../run-tests.js';
import { processObservations, buildNotableLocationKeys } from '../../js/api/ebird.js';

const recentDate = new Date().toISOString().slice(0, 16).replace('T', ' ');

export async function testNotableBadgeOnlyAtLocationWhereReported() {
    const notable = [{ locId: 'L1', speciesCode: 'rarebird' }];
    const keys = buildNotableLocationKeys(notable);

    const atL1 = processObservations(
        [{ locId: 'L1', speciesCode: 'rarebird', comName: 'Rare Bird', obsDt: recentDate }], keys);
    const atL2 = processObservations(
        [{ locId: 'L2', speciesCode: 'rarebird', comName: 'Rare Bird', obsDt: recentDate }], keys);

    assert(atL1[0].isNotable === true, 'Hotspot where the notable record was reported should be badged');
    assert(atL2[0].isNotable === false, 'A different hotspot with the same species must not be badged');
}

export async function testBuildNotableLocationKeysSkipsIncompleteRecords() {
    const keys = buildNotableLocationKeys([
        { locId: 'L1', speciesCode: 'a' },
        { speciesCode: 'b' },
        { locId: 'L3' },
        null
    ]);
    assert(keys.size === 1 && keys.has('L1|a'), 'Only complete records produce keys');
    assert(buildNotableLocationKeys(undefined).size === 0, 'undefined input yields an empty set');
}

export async function testPlainSpeciesCodeSetStillMatchesAnywhere() {
    const birds = processObservations(
        [{ locId: 'L9', speciesCode: 'rarebird', comName: 'Rare Bird', obsDt: recentDate }],
        new Set(['rarebird']));
    assert(birds[0].isNotable === true, 'Legacy species-code sets keep working');
}
