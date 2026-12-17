import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const section = id => page.match(new RegExp(`<section\\b[^>]*id="${id}"[^>]*>[\\s\\S]*?</section>`))?.[0] ?? '';

test('home presents the Sechi42 mark and keyboard-operable scene controls', () => {
    const hero = section('inicio');
    assert.ok(hero.includes('Sergio Anaya') && hero.includes('Data Scientist'), 'missing home heading');
    assert.ok(/<img\b(?=[^>]*id="neural-logo")[^>]*src="images\/logo.png"/.test(hero));
    const modes = hero.match(/<button\b[^>]*data-scene="[^"]+"[^>]*>/g) ?? [];
    assert.deepEqual(modes.map(tag => tag.match(/data-scene="([^"]+)"/)[1]), ['neural', 'agents', 'graph']);
    assert.deepEqual(modes.map(tag => tag.match(/aria-pressed="(\w+)"/)?.[1]), ['true', 'false', 'false']);
    assert.ok(/<button\b[^>]*id="neural-pause"[^>]*aria-label=/.test(hero));
});

test('one page-wide scene precedes navigation with a persistent motion control', () => {
    assert.equal(page.match(/<canvas\b[^>]*id="neural-field"/g)?.length, 1);
    assert.ok(/<body\b[^>]*>\s*<canvas\b[^>]*id="neural-field"[^>]*><\/canvas>\s*<nav\b/.test(page),
        'the scene must sit outside the hero, before the navbar');
    const actions = page.match(/<nav\b[^>]*>[\s\S]*?class="nav-links-actions"([\s\S]*?)<\/nav>/)?.[1];
    const motion = actions?.match(/<button\b[^>]*id="theme-motion"[^>]*>[\s\S]*?<\/button>/)?.[0];
    assert.ok(motion && /aria-label="[^"]+"/.test(motion), 'missing labeled navbar motion button');
    assert.match(motion, /data-play-icon/);
    assert.match(motion, /data-pause-icon/);
});

test('the six project cards pair the published work, artwork and available actions in order', () => {
    const cards = section('projects').match(/<article\b[\s\S]*?<\/article>/g) ?? [];
    const work = [
        ['¿Dónde abrir el próximo supermercado?', 'retail-atlas-1440.webp', 'href="supermercados.html"'],
        ['Causal Fillups', 'causal-fuel-flow.webp', 'data-open-modal="causalModal"'],
        ['YSGA-PyRust', 'ysga-route-optimization.webp', 'Código privado'],
        ['API Fleet 2.0', 'fleet-telemetry.webp'],
        ['Auditoría Inteligente', 'audit-document-flow.webp', 'data-open-modal="auditModal"'],
        ['Brain DS', 'brain_ds_logo.png', 'href="https://github.com/Sechi42/brain_ds"'],
    ];
    assert.equal(cards.length, work.length);
    work.forEach(([name, image, action], i) => {
        assert.ok(cards[i].includes(name) && cards[i].includes(`src="images/${image}"`), name);
        if (action) assert.ok(cards[i].includes(action), `${name}: ${action}`);
        if (i === 2 || i === 3) assert.doesNotMatch(cards[i], /href=|data-open-modal=/);
    });
});

test('search, lab and project disclosure expose accessible controls', () => {
    assert.ok(/<button\b[^>]*aria-keyshortcuts="Control\+k Meta\+k"/i.test(page), 'missing search shortcut');
    assert.ok(/<dialog\b[^>]*aria-labelledby=/.test(page) && page.includes('type="search"'));
    assert.ok(/<button\b[^>]*aria-haspopup="dialog"[^>]*>Laboratorio</.test(page));
    const toggle = section('projects').match(/<button\b[^>]*aria-expanded="false"[^>]*>/)?.[0];
    const target = toggle?.match(/aria-controls="([^"]+)"/)?.[1];
    assert.ok(target && section('projects').includes(`id="${target}"`));
});

test('career, architecture, dashboards and contact remain reachable', () => {
    for (const id of ['projects', 'profile', 'architecture', 'contact']) {
        assert.ok(section(id) && page.includes(`href="#${id}"`), id);
    }
    for (const id of ['auditModal', 'causalModal', 'archModal']) {
        assert.ok(page.includes(`data-open-modal="${id}"`) && page.includes(`id="${id}"`), id);
    }
    assert.ok(section('architecture').includes('diagram-toggle'));
    assert.ok(section('profile').includes('https://www.credly.com/badges/'));
    assert.ok(page.includes('href="dashboards.html"'));
    for (const link of ['utils/Data_Scientist_Sergio_Anaya.pdf', 'mailto:', 'https://www.linkedin.com/', 'https://github.com/Sechi42']) {
        assert.ok(section('contact').includes(`href="${link}`), link);
    }
});
