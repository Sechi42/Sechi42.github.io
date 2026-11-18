import test from 'node:test';
import assert from 'node:assert/strict';
import { demandShares, neighborhoods, existingStores } from '../retail-model.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' vs ' + b);

test('equally attractive, equidistant stores split demand evenly', () => {
    const stores = [{ x: 20, y: 50, size: 1 }, { x: 80, y: 50, size: 1 }];
    const zone = [{ x: 50, y: 50, homes: 10 }];
    const [a, b] = demandShares(stores, zone);
    near(a, .5); near(b, .5);
});

test('moving the proposed store closer increases its share and preserves demand', () => {
    const zone = [{ x: 25, y: 42, homes: 80 }];
    const scenario = x => demandShares([...existingStores, { x, y: 42, size: 1 }], zone);
    assert.ok(scenario(25)[2] > scenario(90)[2]);
    for (const shares of [scenario(25), scenario(90), demandShares(existingStores, neighborhoods)]) {
        near(shares.reduce((sum, value) => sum + value), 1);
        assert.ok(shares.every(n => Number.isFinite(n) && n >= 0 && n <= 1));
    }
});

test('households weight each neighborhood and attractiveness changes the split', () => {
    const stores = [{ x: 20, y: 20, size: 1 }, { x: 80, y: 80, size: 1 }];
    const zones = [{x: 20, y: 20, homes: 3}, {x: 80, y: 80, homes: 1}];
    const left = demandShares(stores, zones.slice(0, 1))[0];
    const right = demandShares(stores, zones.slice(1))[0];
    near(demandShares(stores, zones)[0], (3 * left + right) / 4);
    assert.ok(demandShares([{...stores[0], size: 2}, stores[1]], zones)[0] > demandShares(stores, zones)[0]);
});

test('the same travel limit applies under both interventions; uncovered households stay in the denominator', async () => {
    const { compareOpening } = await import('../retail-model.js');
    const stores = [{x: 0, y: 0, size: 1}];
    const site = {x: 4, y: 0, size: 1};
    const zones = [{x: 2, y: 0, homes: 40}, {x: 5, y: 0, homes: 40}, {x: 20, y: 0, homes: 20}];
    const {without, withOpening} = compareOpening(stores, site, zones, 2);
    // Existing store, candidate, and households beyond the reach of any store.
    without.forEach((v, i) => near(v, [.4, 0, .6][i]));
    withOpening.forEach((v, i) => near(v, [.2, .6, .2][i]));
    near(withOpening[0] - without[0], -.2);
    near(without[2] - withOpening[2], .4);
    const unlimited = compareOpening(stores, site, zones);
    near(unlimited.without.at(-1), 0);
    demandShares([...stores, site], zones).forEach((v, i) => near(v, unlimited.withOpening[i]));
    const unreachable = compareOpening(stores, {x: 99, y: 0, size: 1}, zones, 2);
    assert.deepEqual(unreachable.without, unreachable.withOpening);
});
