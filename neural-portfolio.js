// Home-only behavior. app.js owns the language, theme, menu and architecture dialogs.
const $ = (selector, root = document) => root.querySelector(selector);
const cards = [...document.querySelectorAll('#project-grid article')];
const more = $('#more-projects');
const featured = 3;
const dialog = $('#portfolio-dialog');
const query = $('#portfolio-query');
const results = $('#search-results');
const local = (es, en) => document.documentElement.lang === 'en' ? en : es;

// Keep the original Spanish values for round trips; shared data-i18n keys stay in app.js.
const labels = [];
for (const [suffix, attr] of [['en'], ['label-en', 'aria-label'], ['alt-en', 'alt'], ['placeholder-en', 'placeholder']]) {
    for (const el of document.querySelectorAll(`[data-${suffix}]`)) {
        const es = attr ? el.getAttribute(attr) : el.textContent;
        const en = el.getAttribute(`data-${suffix}`);
        labels.push(() => {
            if (attr) el.setAttribute(attr, local(es, en));
            else el.textContent = local(es, en);
        });
    }
}

function updateMoreLabel() {
    $('span', more).textContent = more.getAttribute('aria-expanded') === 'true'
        ? local('Ver destacados', 'Show featured')
        : `${local('Ver todos', 'View all')} (${cards.length})`;
}
new MutationObserver(() => {
    labels.forEach(render => render());
    updateMoreLabel();
}).observe(document.documentElement, { attributeFilter: ['lang'] });

function closeMenu() {
    const menu = $('#hamburger');
    if (menu.getAttribute('aria-expanded') !== 'true') return;
    if ($('#primaryNav').contains(document.activeElement)) menu.focus();
    menu.click();
}
$('.navbar .logo').addEventListener('click', closeMenu);

function showPanel(name) {
    closeMenu();
    const panel = $(`#${name}-panel`);
    if (name === 'lab') {
        const active = $('#inicio [data-scene][aria-pressed="true"]')?.dataset.scene;
        for (const option of panel.querySelectorAll('[data-mode]')) {
            option.setAttribute('aria-pressed', String(option.dataset.mode === active));
        }
    }
    for (const item of dialog.querySelectorAll('.sheet > div')) item.hidden = item !== panel;
    dialog.setAttribute('aria-labelledby', $('h2', panel).id);
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    ($('input, [tabindex="-1"], button', panel) || $('.sheet-close')).focus({ preventScroll: true });
}

$('.sheet-close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => {
    if (event.target === dialog || event.target.closest('a')) dialog.close();
});

$('#open-lab').addEventListener('click', () => showPanel('lab'));
for (const option of dialog.querySelectorAll('[data-mode]')) {
    option.addEventListener('click', () => {
        // The field follows the reader. Return to the opener, not the hero.
        dialog.close();
        $(`#inicio [data-scene="${option.dataset.mode}"]`).click();
    });
}

function expandProjects(expanded) {
    for (const card of cards.slice(featured)) card.hidden = !expanded;
    more.setAttribute('aria-expanded', String(expanded));
    updateMoreLabel();
}

more.addEventListener('click', () => {
    const expand = more.getAttribute('aria-expanded') === 'false';
    expandProjects(expand);
    if (expand) {
        $('h3 button', cards[featured]).focus({ preventScroll: true });
        cards[featured].scrollIntoView({ block: 'nearest' });
    }
});

// Show details even for unlisted cards, without changing the visitor's gallery filter.
function showProject(index) {
    const card = cards[index];
    const panel = $('#project-panel');
    $('.tag', panel).textContent = $('.tag', card).textContent;
    $('h2', panel).textContent = $('h3', card).textContent;
    $('p', panel).textContent = $('.detail', card).textContent;
    $('.card-image', panel)?.remove();
    $('p', panel).before($('.card-image', card).cloneNode(true));

    const action = $('.btn-card, .project-availability', card);
    const slot = $('#project-action');
    slot.replaceChildren();
    if (action) {
        const copy = action.cloneNode(true);
        if (action.hasAttribute('data-open-modal')) {
            // Let the existing trigger own the diagram, focus trap and focus return.
            copy.removeAttribute('data-open-modal');
            copy.addEventListener('click', () => {
                dialog.close();
                if (card.hidden) expandProjects(true);
                action.scrollIntoView({ block: 'center', behavior: 'instant' });
                action.click();
            });
        }
        slot.append(copy);
    }
    $('#next-project').onclick = () => showProject((index + 1) % cards.length);
    showPanel('project');
}

// Without this module the static page still exposes every description and real link.
cards.forEach((card, index) => {
    const title = $('h3', card);
    const open = document.createElement('button');
    open.type = 'button';
    open.setAttribute('aria-haspopup', 'dialog');
    open.append(title.firstElementChild);
    title.append(open);
    open.addEventListener('click', () => showProject(index));
    $('.summary', card).hidden = false;
    $('.detail', card).hidden = true;
});
more.hidden = cards.length <= featured;
expandProjects(false);

const normalize = value => value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
function search() {
    const term = normalize(query.value.trim());
    results.replaceChildren();
    function result(name, category, keywords, destination) {
        if (!normalize(`${name} ${category} ${keywords}`).includes(term)) return;
        const link = typeof destination === 'string';
        const row = document.createElement(link ? 'a' : 'button');
        if (link) row.href = destination;
        else row.addEventListener('click', destination);
        const label = document.createElement('small');
        label.textContent = category;
        row.append(name, label);
        results.append(row);
    }
    cards.forEach((card, i) => {
        result($('h3', card).textContent, $('.tag', card).textContent, card.textContent, () => showProject(i));
    });
    for (const link of document.querySelectorAll('#primaryNav a')) {
        const target = $(link.hash);
        const keywords = target.id === 'projects' ? '' : target.textContent;
        result(link.textContent, local('Sección', 'Section'), keywords, link.hash);
    }
    result($('#open-lab').textContent, local('Visualización', 'Visualization'), $('#lab-panel').textContent, () => showPanel('lab'));
    result($('#dashboards h2').textContent, 'Tableau', 'dashboards', '#dashboards');
    if (!results.childElementCount) {
        results.textContent = local('Sin coincidencias. Prueba con «AWS» o «rutas».', 'No matches. Try “AWS” or “routes”.');
    }
}

function openSearch() {
    query.value = '';
    search();
    showPanel('search');
}

$('#open-search').addEventListener('click', openSearch);
query.addEventListener('input', search);
$('#search-panel').addEventListener('keydown', event => {
    if (event.isComposing) return;
    if (event.key === 'Enter' && event.target === query) results.firstElementChild?.click();
    if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    const items = [query, ...results.children];
    const step = event.key === 'ArrowDown' ? 1 : -1;
    items[(items.indexOf(event.target) + step + items.length) % items.length].focus();
});
document.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !$('.modal.is-open')) {
        event.preventDefault();
        openSearch();
    }
});

const links = [...document.querySelectorAll('#primaryNav a')];
let active = $('#primaryNav [aria-current]');
function markCurrentSection() {
    const atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 1;
    const current = atEnd ? links.at(-1) : links.findLast(link => $(link.hash).getBoundingClientRect().top <= innerHeight * 0.4);
    if (current === active) return;
    active?.removeAttribute('aria-current');
    current?.setAttribute('aria-current', 'location');
    active = current;
}
addEventListener('scroll', markCurrentSection, { passive: true });
addEventListener('resize', markCurrentSection);
markCurrentSection();
