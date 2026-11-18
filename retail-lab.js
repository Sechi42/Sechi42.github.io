import { compareOpening, existingStores, neighborhoods } from './retail-model.js';

const map = document.querySelector('#retail-map');
const svgNS = 'http://www.w3.org/2000/svg';
const candidate = {x: 53, y: 32, size: 1};
const initial = {...candidate};
const presets = { west: [31, 22], center: [53, 32], east: [76, 53] };
const inputs = Object.fromEntries(['x','y','size'].map(k => [k, document.querySelector('#candidate-' + k)]));
const marker = document.querySelector('#candidate-marker');
const limit = document.querySelector('#travel-limit');
const radii = document.querySelector('#travel-radii');
const rows = [...document.querySelectorAll('[data-store-row]')];
const districtDots = document.querySelector('#district-dots');
for (const zone of neighborhoods) {
    const circle = document.createElementNS(svgNS, 'circle');
    circle.setAttribute('cx', zone.x); circle.setAttribute('cy', zone.y);
    circle.setAttribute('r', Math.sqrt(zone.homes) / 6);
    circle.setAttribute('class', 'district-dot');
    districtDots.append(circle);
}
document.querySelectorAll('[data-fixed-store]').forEach((el,i) => {
    const {x,y} = existingStores[i]; el.setAttribute('transform', 'translate(' + x + ' ' + y + ')');
});

// Allocate tenths by largest remainder so displayed shares always add up to 100.0%.
function percentUnits(shares) {
    const raw = shares.map(n => n * 1000), units = raw.map(Math.floor);
    const rest = 1000 - units.reduce((a,b) => a+b, 0);
    raw.map((v,i) => [v-units[i],i]).sort((a,b) => b[0]-a[0])
        .slice(0,rest).forEach(([,i]) => units[i]++);
    return units;
}
function render() {
    const lang = document.documentElement.lang;
    const fmt = new Intl.NumberFormat(lang, {style:'percent', minimumFractionDigits:1, maximumFractionDigits:1});
    const radius = limit.checked ? Number(limit.value) : Infinity;
    const scenario = compareOpening(existingStores, candidate, neighborhoods, radius);
    const shares = percentUnits(scenario.withOpening);
    const base = percentUnits(scenario.without);
    const points = new Intl.NumberFormat(lang, {minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: 'exceptZero'});
    radii.style.display = limit.checked ? '' : 'none';
    if (limit.checked) [...existingStores, candidate].forEach((store, i) => {
        const ring = radii.children[i];
        ring.setAttribute('cx', store.x); ring.setAttribute('cy', store.y); ring.setAttribute('r', radius);
    });
    marker.setAttribute('transform', 'translate(' + candidate.x + ' ' + candidate.y + ')');
    for (const key of Object.keys(inputs)) inputs[key].value = candidate[key];
    document.querySelector('#candidate-size-value').textContent = new Intl.NumberFormat(lang, {minimumFractionDigits:1}).format(candidate.size) + '×';
    document.querySelector('#candidate-x-value').textContent = candidate.x;
    document.querySelector('#candidate-y-value').textContent = candidate.y;
    rows.forEach((row,i) => {
        row.querySelector('.before-share').textContent = fmt.format(base[i]/1000);
        row.querySelector('.after-share').textContent = fmt.format(shares[i]/1000);
        row.querySelector('.share-change').textContent = points.format((shares[i] - base[i])/10) + ' pp';
        row.querySelector('.share-bar').style.setProperty('--share', shares[i]/1000);
    });
    const homes = neighborhoods.reduce((sum, zone) => sum + zone.homes, 0);
    const gain = Math.round((scenario.without.at(-1) - scenario.withOpening.at(-1)) * homes);
    document.querySelector('#access-gain').textContent = new Intl.NumberFormat(lang).format(gain);
    const candidateShare = fmt.format(shares[2]/1000);
    document.querySelector('#candidate-share').textContent = candidateShare;
    document.querySelector('#map-share').textContent = candidateShare;
    document.querySelectorAll('[data-site]').forEach(btn => {
        const [x,y] = presets[btn.dataset.site];
        btn.setAttribute('aria-pressed', String(x === candidate.x && y === candidate.y));
    });
}
Object.entries(inputs).forEach(([key,input]) => input.addEventListener('input', () => {
    candidate[key] = Number(input.value); render();
}));
document.querySelectorAll('[data-site]').forEach(btn => btn.addEventListener('click', () => {
    [candidate.x, candidate.y] = presets[btn.dataset.site]; render();
}));
limit.addEventListener('change', render);
document.querySelector('#reset-case').addEventListener('click', () => {
    Object.assign(candidate, initial); limit.checked = false; render();
});
let pointer = null;
function positionFrom(event) {
    const matrix = map.getScreenCTM();
    if (!matrix) return;
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    candidate.x = Math.round(Math.max(5, Math.min(95, p.x)));
    candidate.y = Math.round(Math.max(5, Math.min(65, p.y)));
    render();
}
map.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    pointer = e.pointerId; map.setPointerCapture(pointer); positionFrom(e);
});
map.addEventListener('pointermove', e => { if (e.pointerId === pointer) positionFrom(e); });
map.addEventListener('lostpointercapture', () => { pointer = null; });
new MutationObserver(render).observe(document.documentElement, {attributes:true, attributeFilter:['lang']});
document.querySelector('#lab-controls').disabled = false;
render();
