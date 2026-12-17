// The DOM image remains the fallback until its dotted counterpart has painted.
const root = document.documentElement;
const logo = document.getElementById('neural-logo');
const hero = document.getElementById('inicio');
const playback = ['neural-pause', 'theme-motion'].map(id => document.getElementById(id)).filter(Boolean);
const modes = document.querySelectorAll('#inicio [data-scene]');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const turn = 2 * Math.PI;
const clamp = value => Math.max(0, Math.min(1, value));
const stars = Array.from({ length: 320 }, () => [Math.random(), Math.random(), Math.random()]);

let field, matrix, pixels, view, colors;
let scene = 'neural';
let paused = reduced.matches;
let manuallyPaused = false;
// The emblem opens once. Its clock is independent of the looping wallpaper.
const openingDuration = 2.6;
let opening = paused ? openingDuration : 0;
let markDirty = true;
let elapsed = 0;
let intensity = 1;
let frame, lastTime, moved;
let backdrop = 0;
let lastBlendTime;

function sampleLogo() {
    const canvas = document.createElement('canvas');
    canvas.width = 100;
    canvas.height = 68;
    const mask = canvas.getContext('2d');
    if (!mask || !logo.naturalWidth) return [];

    // Crop the transparent padding in the original 1280 × 1280 images/logo.png.
    mask.imageSmoothingQuality = 'high';
    mask.drawImage(logo, 125, 273, 1028, 696, 0, 0, 100, 68);
    const { data } = mask.getImageData(0, 0, 100, 68);
    const cells = [];
    for (let i = 0; i < 6800; i++) {
        if (data[4 * i + 3] < 120) continue;
        const x = i % 100 + 0.5;
        const y = Math.floor(i / 100) + 0.5;
        // Three sources in normalized logo coordinates, not a random particle cloud.
        const distance = Math.min(Math.hypot(x - 41, y - 36),
            Math.hypot(x - 54, y - 29), Math.hypot(x - 54, y - 43));
        const grain = (i * 17 + Math.floor(y) * 3) % 10;
        const tone = Math.round(clamp(0.62 - y / 170 + grain / 21) * 9) / 9;
        const delay = distance < 4 ? 0 : distance * 0.021 + grain * 0.009;
        cells.push({ x, y, tone, delay });
    }
    return cells;
}

function fit(context, box, width = box.width, height = box.height) {
    const ratio = Math.min(window.devicePixelRatio || 1, context === field ? 1.5 : 2);
    const canvas = context.canvas;
    const w = Math.round(box.width * ratio);
    const h = Math.round(box.height * ratio);
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    context.setTransform(w / width, 0, 0, h / height, 0, 0);
}

function measure() {
    const box = field.canvas.getBoundingClientRect();
    const mark = matrix.canvas.getBoundingClientRect();
    const { width, height } = box;
    if (!width || !height || !mark.width || !mark.height) return false;
    fit(field, box);
    fit(matrix, mark, 100, 68);
    markDirty = true;

    // Anchor the network to the rendered logo, not to a viewport breakpoint.
    const cx = mark.left - box.left + mark.width / 2;
    const cy = mark.top - box.top + mark.height / 2;
    const stacked = cx < width * 0.58;
    const boundary = stacked ? 0 : width / 2;
    // Leave a lane for the fixed ribbons outside the moving nodes and their halos.
    const gutter = stacked ? width * 0.1 : 12;
    const rx = Math.min(mark.width * 0.81, cx - boundary - gutter, width - cx - gutter);
    if (rx <= 0) return false;
    const ry = mark.height / 2 + 16;
    const anchorY = cy + window.scrollY;
    // Blend over the whole cover, not just the few pixels where the logo exits.
    // On short screens let the logo come into view before fading away from it.
    const start = Math.max(0, anchorY - height * 0.7);
    const span = Math.max(1, hero.offsetHeight - start);
    view = { width, height, cx, cy, stacked, rx, ry, mark, anchorY, start, span };

    const style = getComputedStyle(root);
    const token = name => style.getPropertyValue(`--${name}`).trim();
    const cyan = token('accent-color');
    const violet = token('accent-2');
    const ink = token('text-primary');
    const brand = matrix.createLinearGradient(2, 14, 95, 52);
    brand.addColorStop(0, cyan);
    brand.addColorStop(0.23, ink);
    brand.addColorStop(0.42, cyan);
    brand.addColorStop(1, violet);
    // Keep the mark's spectrum constant while the surrounding light changes direction.
    const left = scene === 'neural' ? cyan : violet;
    const right = scene === 'agents' ? cyan : violet;
    const wave = field.createLinearGradient(0, 0, width, 0);
    wave.addColorStop(0, token(left === cyan ? 'accent-hover' : 'accent-2-strong'));
    wave.addColorStop(0.12, left);
    wave.addColorStop(stacked ? 0.42 : 0.55, cyan);
    wave.addColorStop(0.88, right);
    wave.addColorStop(1, token(right === cyan ? 'accent-hover' : 'accent-2-strong'));
    colors = { left, right, ink, brand, wave };
    return true;
}

function backdropTarget() {
    const t = clamp((window.scrollY - view.start) / view.span);
    return t * t * (3 - 2 * t);
}

// The logo follows the document exactly. Ease only the exchange of light between
// the foreground and the edges, so wheel notches don't switch the scene in steps.
function followScroll() {
    if (!view || document.hidden) return;
    const cy = view.anchorY - window.scrollY;
    if (cy === view.cy || (window.scrollY >= view.start + view.span &&
        view.anchorY - view.cy >= view.start + view.span)) return;
    view.cy = cy;
    moved = true;
    frame ??= requestAnimationFrame(animate);
}

function drawMark() {
    if (!markDirty) return;
    const rest = opening >= openingDuration;
    const scale = 1 - 0.18 * (1 - clamp(opening / 1.3)) ** 3;
    matrix.clearRect(0, 0, 100, 68);
    matrix.save();
    matrix.translate(50 * (1 - scale), 34 * (1 - scale));
    matrix.scale(scale, scale);
    matrix.fillStyle = colors.brand;
    for (const { x, y, tone, delay } of pixels) {
        const progress = delay === 0 ? 1 : clamp((opening + 0.13 - delay) / 0.27);
        if (!progress) continue;
        const reveal = progress * progress * (3 - 2 * progress);
        const size = (0.52 + 0.19 * tone) * (0.6 + 0.4 * reveal);
        matrix.globalAlpha = reveal * (0.48 + 0.52 * tone);
        matrix.fillRect(x - size / 2, y - size / 2, size, size);
    }
    if (!rest && opening > 1.28) {
        const x = (opening - 1.28) * 131 - 30;
        const glint = matrix.createLinearGradient(x, 0, x + 21, 9);
        glint.addColorStop(0, 'transparent');
        glint.addColorStop(0.5, colors.ink);
        glint.addColorStop(1, 'transparent');
        matrix.globalCompositeOperation = 'source-atop';
        matrix.globalAlpha = 0.85;
        matrix.fillStyle = glint;
        matrix.fillRect(0, 0, 100, 68);
    }
    matrix.restore();
    markDirty = !rest;
}

function drawWave() {
    const { width, cx, cy, mark, stacked } = view;
    const columns = Math.min(224, Math.ceil(width / 4));
    const rows = stacked ? 20 : 26;
    const depth = mark.height;
    field.fillStyle = colors.wave;
    for (let row = 0; row < rows; row++) {
        const v = row / (rows - 1);
        const size = 0.65 + v * 0.94;
        for (let col = -2; col <= columns; col++) {
            const u = (col + v * 1.8) / columns;
            const x = u * width;
            const clear = stacked ? 1 : clamp((u - 0.39) * 5);
            const base = cy + depth * (1 - clear * 0.36);
            const fold = Math.sin(10 * u - 3.8 * v + elapsed * 0.37);
            const ripple = Math.sin(16 * u + 1.7 * v - elapsed * 0.26);
            const y = base + depth * (0.5 * v - 0.25 + 0.23 * fold + 0.1 * ripple - 0.54 * u ** 6);
            const edge = clamp(Math.abs(x - cx) / mark.width * 1.8);
            const light = 0.52 + 0.45 * Math.cos(7 * v + 7 * u + elapsed * 0.32);
            const fade = stacked ? clamp(Math.min(u, 1 - u) * 6)
                : Math.max(clear, 0.58 * clamp(((y - cy) / depth - 0.8) * 6));
            field.globalAlpha = intensity * fade * (0.24 + edge * 0.76) * (0.36 + v * 0.64) * light;
            field.fillRect(x, y, size, size);
        }
    }
}

function glow(x, y, r, tone, opacity, point = false) {
    const light = field.createRadialGradient(x, y, 0, x, y, r);
    if (point) {
        light.addColorStop(0.08, colors.ink);
        light.addColorStop(0.16, tone);
        light.addColorStop(0.2, `${tone}66`);
    } else light.addColorStop(0, tone);
    light.addColorStop(1, `${tone}00`);
    field.fillStyle = light;
    field.globalAlpha = intensity * opacity;
    field.fillRect(x - r, y - r, 2 * r, 2 * r);
}

function spark({ x, y }, size = 2) {
    glow(x, y, size * 6, x < view.cx ? colors.left : colors.right, 1, true);
}

function link(a, b, progress) {
    field.beginPath();
    field.moveTo(a.x, a.y);
    field.lineTo(b.x, b.y);
    field.globalAlpha = intensity * 0.32;
    field.stroke();
    if (progress !== undefined) {
        const t = progress % 1;
        spark({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, 1.6);
    }
}

function orbit(angle, inset = 0) {
    const { cx, cy, rx, ry } = view;
    return { x: cx + (rx - inset) * Math.cos(angle), y: cy + (ry - inset) * Math.sin(angle) };
}

function neural() {
    const { cx, cy, rx, ry, mark, width } = view;
    for (const side of [-1, 1]) {
        const tilt = side * 0.26;
        field.beginPath();
        field.ellipse(cx, cy, rx, ry * 0.78, tilt, 0, turn);
        field.globalAlpha = intensity * (side < 0 ? 0.32 : 0.15);
        field.stroke();
        for (let i = 0; i < 3; i++) {
            const angle = i * turn / 3 + side * (elapsed * 0.07 + 0.43);
            const x = rx * Math.cos(angle);
            const y = ry * 0.78 * Math.sin(angle);
            spark({
                x: cx + x * Math.cos(tilt) - y * Math.sin(tilt),
                y: cy + y * Math.cos(tilt) + x * Math.sin(tilt),
            }, i === 0 ? 2.8 : 1.6);
        }

        const outer = side < 0 || view.stacked ? rx : Math.min(width - cx - 12, mark.width * 0.82);
        const inner = Math.min(mark.width * 0.56, outer - 24);
        const layer = (radius, offset) => Array.from({ length: 4 }, (_, i) => {
            const lane = (i - 1.5) * 0.56;
            return {
                x: cx + side * radius * (1 - 0.15 * lane ** 2) + 6 * Math.sin(elapsed * 0.3 + i + offset),
                y: cy + ry * (lane - side * 0.09) + 9 * Math.cos(3 * i + offset + elapsed * 0.43),
            };
        });
        const input = layer(side < 0 ? outer : inner, 0);
        const output = layer(side < 0 ? inner : outer, 2);
        input.forEach((node, i) => {
            output.forEach((end, j) => {
                if (Math.abs(i - j) > 1) return;
                link(node, end, i === j ? elapsed * 0.35 + i * 0.31 : undefined);
            });
            spark(node, i % 2 ? 2 : 3);
            spark(output[i], i % 2 ? 3 : 2);
        });
    }
}

function coordinator(hub) {
    field.beginPath();
    field.arc(hub.x, hub.y, 10, 0, turn);
    field.globalAlpha = intensity * 0.65;
    field.stroke();
    spark(hub, 4);
}

function agents() {
    // Each ringed coordinator travels with two workers and relays to the next team.
    const step = turn / 6;
    for (let i = 0; i < 6; i++) {
        const angle = i * step + elapsed * 0.08;
        const hub = orbit(angle);
        link(hub, orbit(angle + step), elapsed * 0.28);
        for (const side of [-1, 1]) {
            const worker = orbit(angle + side * 0.23, 13 + 6 * Math.sin(elapsed + i));
            link(hub, worker);
            spark(worker);
        }
        coordinator(hub);
    }
}

function cluster(hub, i, reach) {
    let previous;
    for (let j = 0; j < 5; j++) {
        const angle = j * turn / 5 + i + elapsed * 0.05;
        const radius = reach * (j % 2 ? 0.65 : 1);
        const leaf = { x: hub.x + radius * Math.cos(angle), y: hub.y + radius * Math.sin(angle) };
        link(hub, leaf);
        if (previous) link(previous, leaf);
        spark(leaf, 1.8);
        previous = leaf;
    }
    spark(hub, 3.8);
}

function graph() {
    const hubs = [-0.83, 0.05, 0.99, 2.25, 3.1, 4.09].map(angle => orbit(angle, 12));
    hubs.forEach((hub, i) => {
        link(hub, hubs[(i + 1) % hubs.length], elapsed * 0.19 + i * 0.4);
        cluster(hub, i, view.mark.width * 0.085);
    });
}

// A foreshortened sheet on each edge: folds bunch up into bright seams, then fan out.
function ribbon(edge, side, span, phase) {
    const { width, height } = view;
    const steps = Math.min(156, Math.ceil(height / 5));
    const rows = width < 650 ? 11 : 17;
    field.fillStyle = colors.wave;
    for (let i = -2; i <= steps + 2; i++) {
        const u = i / steps;
        const bend = 0.32 + 0.34 * Math.sin(6 * u + phase + elapsed * 0.21);
        const twist = 10 * u + phase - elapsed * 0.32;
        for (let j = 0; j < rows; j++) {
            const v = j / (rows - 1);
            const depth = bend + 0.64 * (v - 0.5) + 0.23 * Math.sin(twist - 3.8 * v);
            if (depth < 0) continue;
            const x = edge - side * span * depth;
            const y = height * u + (v - 0.5) * 18;
            const size = 0.75 + v;
            const light = 0.58 + 0.42 * Math.cos(7 * v + twist + elapsed * 0.8);
            field.globalAlpha = intensity * light * (0.36 + 0.64 * v) * clamp((1 - depth) * 1.6);
            field.fillRect(x, y, size, size);
        }
    }
}

function margin(side) {
    const { width, height } = view;
    const edge = side < 0 ? 0 : width;
    const span = Math.min(270, width * 0.19);
    const phase = (side < 0 ? 0 : 3.2) + (scene === 'neural' ? 0 : scene === 'agents' ? 2 : 4);
    glow(edge, height * (side < 0 ? 0.72 : 0.31), span * 1.7, side < 0 ? colors.left : colors.right, 0.18);
    ribbon(edge, side, span, phase);

    // Thread the same vocabulary as the hero along the margins, never across the copy.
    const steps = Math.max(3, Math.min(8, Math.round(height / 145)));
    let last, peer;
    for (let i = -1; i <= steps; i++) {
        const angle = phase + 2.1 * i + elapsed * 0.24;
        const x = edge - side * span * (0.24 + 0.14 * Math.sin(angle));
        const y = height * (i + 0.5 + 0.17 * Math.cos(angle)) / steps;
        const hub = { x, y };
        if (last) link(last, hub, elapsed * 0.23 + i * 0.37);
        if (scene === 'agents') {
            for (const sign of [-1, 1]) {
                const r = Math.min(span * 0.22, 36) * sign;
                const worker = { x: x + r * Math.cos(angle), y: y + r * Math.sin(angle) };
                link(hub, worker);
                spark(worker);
            }
            coordinator(hub);
        } else if (scene === 'graph') {
            cluster(hub, i, Math.min(span * 0.22, 42));
        } else {
            const next = { x: x - side * span * 0.31, y: y + height / steps * 0.44 };
            link(hub, next);
            if (peer) {
                link(peer, next);
                link(peer, hub, elapsed * 0.32 + i * 0.53);
            }
            spark(hub, i % 2 ? 3.1 : 2.3);
            spark(next, 1.6);
            peer = next;
        }
        last = hub;
    }
}

function draw() {
    moved = false;
    const { width, height, cx, cy, mark, stacked } = view;
    const distance = Math.min(cy, height - cy);
    const focus = 1 - backdrop;
    field.clearRect(0, 0, width, height);
    field.lineWidth = 0.85;
    field.strokeStyle = colors.wave;
    field.fillStyle = colors.wave;
    intensity = (1 - 0.86 * focus) * (width < 650 ? 0.55 : 0.9);
    if (root.dataset.theme === 'light') intensity *= 0.68;
    for (const [u, v, phase] of stars) {
        const x = u * width;
        const y = v * height + 6 * Math.cos(phase * turn + elapsed * 0.2);
        const behindMark = stacked ? clamp((y - cy) / mark.height + 0.8) : clamp((u - 0.35) * 4);
        const fade = focus * behindMark + intensity * (0.14 + 3.4 * (u - 0.5) ** 2);
        field.globalAlpha = fade * (0.38 + 0.32 * Math.sin(phase * turn + elapsed * 0.7));
        field.fillRect(x, y, 1.5, 1.5);
        if (v * 37 % 1 < 0.05) {
            field.fillRect(x - 2, y + 0.4, 5.5, 0.7);
            field.fillRect(x + 0.4, y - 2, 0.7, 5.5);
        }
    }
    margin(-1);
    margin(1);
    if (distance > -mark.height / 2) {
        drawMark();
        logo.hidden = true;
    }
    if (!focus || distance < -mark.height * 1.6) return;

    intensity = focus;
    const radius = mark.width * (stacked ? 0.44 : 0.6);
    glow(cx - mark.width * 0.26, cy, radius, colors.left, 0.09);
    glow(cx + mark.width * 0.26, cy, radius, colors.right, 0.09);
    drawWave();
    if (scene === 'agents') agents();
    else if (scene === 'graph') graph();
    else neural();
}

function animate(now) {
    frame = null;
    if (document.hidden) return;
    lastTime ??= now;
    const delta = now - lastTime;
    const advance = !paused && delta >= 1000 / 32;
    if (advance) {
        elapsed += Math.min(delta, 80) / 1000;
        if (opening < openingDuration && view.cy > -view.mark.height / 2) {
            opening = Math.min(openingDuration, opening + delta / 1000);
        }
        lastTime = now;
    }
    if (advance || moved) {
        const target = backdropTarget();
        const dt = now - (lastBlendTime ?? now);
        lastBlendTime = now;
        if (paused || Math.abs(target - backdrop) < 0.001) backdrop = target;
        else backdrop += (target - backdrop) * (1 - Math.exp(-dt / 110));
        draw();
    }
    if (!paused) frame = requestAnimationFrame(animate);
}

function refresh() {
    cancelAnimationFrame(frame);
    frame = lastTime = null;
    if (paused) opening = openingDuration;
    for (const mode of modes) mode.setAttribute('aria-pressed', String(mode.dataset.scene === scene));
    const english = root.lang.startsWith('en');
    const label = paused
        ? (english ? 'Play animation' : 'Reproducir animación')
        : (english ? 'Pause animation' : 'Pausar animación');
    for (const control of playback) {
        control.title = label;
        control.setAttribute('aria-label', label);
        control.querySelector('[data-pause-icon]').toggleAttribute('hidden', paused);
        control.querySelector('[data-play-icon]').toggleAttribute('hidden', !paused);
    }
    if (document.hidden || !measure()) return;
    backdrop = backdropTarget();
    lastBlendTime = undefined;
    draw();
    if (!paused) frame = requestAnimationFrame(animate);
}

function start() {
    root.dataset.graphMode = scene;
    try {
        field = document.getElementById('neural-field').getContext('2d');
        matrix = document.getElementById('neural-matrix').getContext('2d');
        pixels = sampleLogo();
    } catch {
        // Canvas readback can be denied, e.g. when opening a local file.
        pixels = [];
    }
    if (!field || !matrix || !pixels.length) {
        for (const button of [...modes, ...playback]) button.disabled = true;
        return;
    }
    for (const button of modes) {
        button.addEventListener('click', () => {
            scene = button.dataset.scene;
            root.dataset.graphMode = scene;
            refresh();
        });
    }
    for (const button of playback) {
        button.addEventListener('click', () => {
            paused = !paused;
            manuallyPaused = paused;
            refresh();
        });
    }
    // The home wordmark also replays the introduction without restarting the field.
    document.querySelector('.navbar .logo')?.addEventListener('click', () => {
        if (!paused && !reduced.matches) {
            opening = 0;
            markDirty = true;
        }
    });
    // Start still under reduced motion; allow an explicit play without overriding the OS preference.
    reduced.addEventListener('change', () => {
        paused = reduced.matches || manuallyPaused;
        refresh();
    });
    window.addEventListener('scroll', followScroll, { passive: true });
    document.addEventListener('visibilitychange', refresh);
    new MutationObserver(refresh).observe(root, { attributeFilter: ['lang', 'data-theme'] });
    const observer = new ResizeObserver(refresh);
    observer.observe(field.canvas);
    observer.observe(matrix.canvas);
    observer.observe(hero);
    refresh();
}

if (logo?.complete) start();
else if (logo) {
    logo.addEventListener('load', start, { once: true });
    logo.addEventListener('error', start, { once: true });
}
