// Fictional neighborhood centroids and household counts. Map units are arbitrary.
export const neighborhoods = [
    { x: 14, y: 14, homes: 160 }, { x: 38, y: 12, homes: 120 },
    { x: 66, y: 17, homes: 180 }, { x: 88, y: 24, homes: 100 },
    { x: 14, y: 43, homes: 130 }, { x: 40, y: 52, homes: 110 },
    { x: 62, y: 50, homes: 120 }, { x: 86, y: 59, homes: 80 }
];
export const existingStores = [
    { x: 23, y: 28, size: 1 }, { x: 78, y: 40, size: 1 }
];

// Huff weights are normalized within each neighborhood, not across the whole city.
// Minimum distance of two map units keeps a coincident store and centroid finite.
function allocate(stores, zones, maxDistance) {
    const totals = [...stores.map(() => 0), 0]; // Last bucket: no reachable store.
    const households = zones.reduce((sum, zone) => sum + zone.homes, 0);
    for (const zone of zones) {
        const weights = stores.map(store => {
            const d2 = (store.x - zone.x) ** 2 + (store.y - zone.y) ** 2;
            return d2 <= maxDistance ** 2 ? store.size / Math.max(4, d2) : 0;
        });
        const sum = weights.reduce((a, b) => a + b, 0);
        if (sum === 0) totals[stores.length] += zone.homes;
        else weights.forEach((weight, i) => { totals[i] += zone.homes * weight / sum; });
    }
    return totals.map(n => n / households);
}

export function demandShares(stores, zones) {
    return allocate(stores, zones, Infinity).slice(0, -1);
}

// Intervene only on whether the candidate opens; keep population and reach fixed.
export function compareOpening(stores, candidate, zones, maxDistance = Infinity) {
    const without = allocate(stores, zones, maxDistance);
    without.splice(stores.length, 0, 0); // The unopened candidate has zero share.
    return {without, withOpening: allocate([...stores, candidate], zones, maxDistance)};
}
