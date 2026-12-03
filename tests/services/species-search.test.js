import { assert } from '../run-tests.js';
import { SpeciesSearch, groupObservationsByLocation, sortSightingsByDistance } from '../../js/services/species-search.js';

function createMockTaxonomy() {
    return [
        { category: 'species', speciesCode: 'sp1', comName: 'American Robin', sciName: 'Turdus migratorius', familyComName: 'Thrushes' },
        { category: 'species', speciesCode: 'sp2', comName: 'American Crow', sciName: 'Corvus brachyrhynchos', familyComName: 'Crows' },
        { category: 'species', speciesCode: 'sp3', comName: 'European Starling', sciName: 'Sturnus vulgaris', familyComName: 'Starlings' },
        { category: 'species', speciesCode: 'sp4', comName: 'Bald Eagle', sciName: 'Haliaeetus leucocephalus', familyComName: 'Hawks' }
    ];
}

export async function testSpeciesSearchPrefixAndContainsMatches() {
    // Mock ebirdApi with only getTaxonomy used by SpeciesSearch.
    const mockApi = {
        async getTaxonomy() {
            return createMockTaxonomy();
        }
    };

    const search = new SpeciesSearch(mockApi);
    await search.loadTaxonomy();

    const prefixResults = search.searchSpecies('American', 10);
    assert(prefixResults.length === 2, 'Expected two species starting with "American"');

    const containsResults = search.searchSpecies('Starling', 10);
    assert(containsResults.length === 1, 'Expected one species containing "Starling"');
    assert(containsResults[0].commonName === 'European Starling', 'Expected European Starling match');
}

export async function testSpeciesSearchRespectsLimit() {
    const mockApi = {
        async getTaxonomy() {
            return createMockTaxonomy();
        }
    };

    const search = new SpeciesSearch(mockApi);
    await search.loadTaxonomy();

    const results = search.searchSpecies('a', 2); // query too short should return empty
    assert(results.length === 0, 'Queries shorter than 2 characters should return empty array');

    const longerResults = search.searchSpecies('American', 1);
    assert(longerResults.length === 1, 'Expected limit to be enforced');
}


export async function testGroupObservationsByLocationGroupsAndSortsByRecency() {
    const obs = [
        { locId: 'L1', locName: 'A', lat: 1, lng: 1, locationPrivate: false, obsDt: '2026-08-01 07:00', howMany: 2 },
        { locId: 'L2', locName: 'B', lat: 2, lng: 2, locationPrivate: true, obsDt: '2026-08-05 07:00', howMany: 1 },
        { locId: 'L1', locName: 'A', lat: 1, lng: 1, locationPrivate: false, obsDt: '2026-08-03 07:00', howMany: 7 }
    ];
    const grouped = groupObservationsByLocation(obs);

    assert(grouped.length === 2, `Expected 2 locations, got ${grouped.length}`);
    assert(grouped[0].locId === 'L2', 'Most recently seen location should be first');
    const l1 = grouped.find(g => g.locId === 'L1');
    assert(l1.observationCount === 2, 'L1 should have 2 observations');
    assert(l1.highestCount === 7, 'L1 highest count should be 7');
    assert(l1.lastSeen === '2026-08-03 07:00', 'L1 lastSeen should be the newest');
    assert(l1.isHotspot === true && grouped[0].isHotspot === false, 'isHotspot follows locationPrivate');
    assert(groupObservationsByLocation(null).length === 0, 'null input yields empty array');
}

export async function testSortSightingsByDistanceSortsNearestFirst() {
    const sightings = [
        { locId: 'far', lat: 10, lng: 10 },
        { locId: 'near', lat: 0.1, lng: 0.1 },
        { locId: 'mid', lat: 2, lng: 2 }
    ];
    const sorted = sortSightingsByDistance(sightings, 0, 0);

    assert(sorted.map(s => s.locId).join(',') === 'near,mid,far', 'Expected nearest first');
    assert(sorted.every(s => typeof s.distance === 'number' && s.distance >= 0), 'Distances should be attached');
}

export async function testFindNearestSpeciesSightingsUsesNearestEndpointAndSorts() {
    let args = null;
    const api = {
        async getNearestSpeciesObservations(...a) {
            args = a;
            return [
                { locId: 'L9', locName: 'Far', lat: 20, lng: 20, obsDt: '2026-08-05 07:00' },
                { locId: 'L8', locName: 'Close', lat: 1, lng: 1, obsDt: '2026-08-01 07:00' }
            ];
        }
    };
    const search = new SpeciesSearch(api);
    const result = await search.findNearestSpeciesSightings('blujay', 0, 0);

    assert(args[0] === 'blujay' && args[3] === 30 && args[4] === 10, `Unexpected args: ${JSON.stringify(args)}`);
    assert(result[0].locId === 'L8', 'Closest location should come first');
    assert(result[0].distance < result[1].distance, 'Distances should be ascending');
}
