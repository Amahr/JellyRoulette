/**
 * Frontend smoke test for JellyRoulette in a simulated DOM (jsdom).
 * Does not replace testing in a real Jellyfin server, but verifies that:
 *   - the loader injects entry points in both layouts,
 *   - the overlay builds and opens,
 *   - filters render from the mocked API,
 *   - a spin stops with the winner EXACTLY in front of the pointer.
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

// Resolved relative to this file so it works from any cwd.
const WEB = path.resolve(__dirname, '..', '..', 'Jellyfin.Plugin.JellyRoulette', 'Web');
const loaderSrc = fs.readFileSync(path.join(WEB, 'roulette.loader.js'), 'utf8');
const uiSrc = fs.readFileSync(path.join(WEB, 'roulette.js'), 'utf8');

let failures = 0;
function check(name, cond, extra) {
    if (cond) {
        console.log('  ✓ ' + name);
    } else {
        failures++;
        console.log('  ✗ ' + name + (extra ? '  → ' + extra : ''));
    }
}

function makeDom(layout, mobile) {
    const dom = new JSDOM(`<!DOCTYPE html><html><head></head><body>
        ${layout === 'legacy'
            ? '<div class="skinHeader"><div class="headerLeft"></div><div class="headerRight"><button class="headerButton headerSearchButton"></button><button class="headerButton headerUserButton"></button></div></div><div class="mainDrawer"><div class="drawerContent"><a class="navMenuOption" href="#/home">Home</a></div></div>'
            : '<header class="MuiAppBar-root"><div class="MuiToolbar-root"><button class="menu">m</button><div class="nav"></div><div class="buttons"></div><div class="usermenu"></div></div></header>'}
    </body></html>`, {
        url: 'http://jellyfin.local/web/index.html',
        pretendToBeVisual: true,
        runScripts: 'outside-only'
    });
    // Simulate a Spanish browser: this suite asserts Spanish UI strings
    // and the plugin's language detection reads navigator.language.
    Object.defineProperty(dom.window.Navigator.prototype, 'language', {
        get: function () { return 'es-ES'; },
        configurable: true
    });

    const w = dom.window;

    // jsdom does not evaluate real media queries: mock them to test mobile mode.
    w.matchMedia = (query) => ({
        media: query,
        matches: !!mobile && /max-width:\s*700px/.test(query),
        addListener() {}, removeListener() {},
        addEventListener() {}, removeEventListener() {}, dispatchEvent() { return false; }
    });

    // --- Mock ApiClient matching the contract used by the plugin ---
    const ITEMS = [];
    for (let i = 0; i < 40; i++) {
        ITEMS.push({
            id: 'item-' + i,
            name: 'Movie ' + i,
            type: i % 3 === 0 ? 'Series' : 'Movie',
            year: 1990 + (i % 35),
            overview: 'Mock overview number ' + i,
            genres: ['Horror', 'Comedy'],
            communityRating: 5 + (i % 5),
            officialRating: 'PG-13',
            runTimeMinutes: 80 + i,
            hasPrimaryImage: true,
            played: false,
            isFavorite: i % 7 === 0
        });
    }

    const GENRES = [
        { name: 'Horror', movieCount: 30, seriesCount: 5, totalCount: 35 },
        { name: 'Comedy', movieCount: 80, seriesCount: 12, totalCount: 92 },
        { name: 'Action', movieCount: 55, seriesCount: 9, totalCount: 64 }
    ];

    const LIBS = [
        { id: 'lib-movies', name: 'Movies', collectionType: 'movies' },
        { id: 'lib-music', name: 'Music', collectionType: 'music' }
    ];

    w.__calls = [];

    w.ApiClient = {
        accessToken: () => 'FAKE-TOKEN',
        serverAddress: () => 'http://jellyfin.local',
        getImageUrl: (id, opts) => 'http://jellyfin.local/Items/' + id + '/Images/Primary?maxWidth=' + (opts && opts.maxWidth),
        ajax: (o) => {
            w.__calls.push(o.url);
            const u = new URL(o.url);
            const p = u.pathname;
            const q = u.searchParams;
            return new Promise((resolve) => {
                setTimeout(() => {
                    if (p.endsWith('/Genres')) return resolve(GENRES);
                    if (p.endsWith('/Libraries')) return resolve(LIBS);
                    if (p.endsWith('/Info')) {
                        return resolve({
                            name: 'JellyRoulette', version: '1.0.0', id: 'guid',
                            ui: { enableInjection: true, spinDurationMs: 900, candidates: 20 },
                            defaults: { mediaType: 'both', unwatchedOnly: false, maxGenreChips: 40 }
                        });
                    }
                    if (p.endsWith('/Spin')) {
                        const excluded = (q.get('excludeIds') || '').split(',').filter(Boolean);
                        const pool = ITEMS.filter((it) => excluded.indexOf(it.id) === -1);
                        if (pool.length === 0 || w.__forceEmptySpin) {
                            return resolve({
                                winner: null,
                                candidates: [],
                                totalMatches: 0,
                                filters: {
                                    mediaType: q.get('mediaType') || 'both',
                                    unwatchedOnly: q.get('unwatchedOnly') === 'true',
                                    genres: (q.get('genres') || '').split(',').filter(Boolean),
                                    libraryId: q.get('libraryId') || null,
                                    includeItemTypes: ['Movie', 'Series']
                                }
                            });
                        }
                        const winner = Object.assign({}, pool.find((it) => it.id === 'item-7') || pool[0]);
                        const candidates = pool.filter((it) => it.id !== winner.id).slice(0, 20);
                        return resolve({
                            winner,
                            candidates,
                            totalMatches: pool.length,
                            filters: {
                                mediaType: q.get('mediaType') || 'both',
                                unwatchedOnly: q.get('unwatchedOnly') === 'true',
                                genres: (q.get('genres') || '').split(',').filter(Boolean),
                                libraryId: q.get('libraryId') || null,
                                includeItemTypes: ['Movie', 'Series']
                            }
                        });
                    }
                    resolve(null);
                }, 5);
            });
        }
    };

    return dom;
}

async function run(layout, mobile) {
    console.log('\n=== Layout: ' + layout + (mobile ? ' (mobile)' : ' (desktop)') + ' ===');
    const dom = makeDom(layout, mobile);
    const w = dom.window;

    w.eval(loaderSrc);
    // The loader polls for an active session; give it time.
    await new Promise((r) => setTimeout(r, 1200));

    check('loader booted', !!w.JellyRoulette && !!w.JellyRoulette.base, JSON.stringify(w.JellyRoulette && w.JellyRoulette.base));
    check('CSS injected', !!w.document.getElementById('jr-styles'));

    const entry = w.document.querySelector('.jr-header-button');
    check('header button injected', !!entry);
    const entrySvg = entry && entry.querySelector('svg');
    check('header SVG icon has explicit dimensions (24x24)',
        !!entrySvg && entrySvg.getAttribute('width') === '24' && entrySvg.getAttribute('height') === '24');
    const drawerLink = w.document.querySelector('.jr-drawer-link');
    check('drawer navigation link', layout === 'legacy' ? !!drawerLink : true);

    // Preload UI
    await new Promise((r) => setTimeout(r, 1200));
    w.eval(uiSrc);
    check('UI loaded', w.JellyRoulette.uiLoaded === true);
    check('no i18n globals leaked (window.t / window.initI18n)',
        typeof w.t === 'undefined' && typeof w.initI18n === 'undefined');

    w.JellyRoulette.open();
    await new Promise((r) => setTimeout(r, 600));

    const overlay = w.document.getElementById('jr-overlay');
    check('overlay opened', !!overlay && overlay.dataset.open === 'true');
    const pointerSvg = overlay && overlay.querySelector('.jr-pointer svg.jr-arrowhead-svg');
    const pointerGrads = pointerSvg ? pointerSvg.querySelectorAll('defs linearGradient').length : 0;
    check('golden arrowhead SVG pointer with gradients', !!pointerSvg && pointerGrads >= 3,
        'grads=' + pointerGrads);
    check('sampled theme uses --jr-sampled-* without overriding --jr-accent',
        !overlay.style.getPropertyValue('--jr-accent') && !!overlay.style.getPropertyValue('--jr-sampled-accent'));

    const chips = overlay.querySelectorAll('.jr-chip');
    check('genre chips rendered (4 = All + 3)', chips.length === 4, 'got: ' + chips.length);
    check('genre translated to Spanish', /Terror/.test(chips[1].textContent), chips[1].textContent);

    const libOptions = overlay.querySelectorAll('#jr-filter-library option');
    check('libraries filtered (All + Movies)', libOptions.length === 2, 'got: ' + libOptions.length);

    // Select a genre and verify it is sent in the request
    chips[1].dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 300));

    w.JellyRoulette.spin();
    await new Promise((r) => setTimeout(r, 3500));

    const spinCall = w.__calls.filter((c) => c.indexOf('/Spin') !== -1).pop();
    check('spin sent the selected genre', /genres=Horror/.test(spinCall || ''), spinCall);

    const result = w.document.getElementById('jr-result');
    check('result card visible', result.dataset.show === 'true');

    const title = result.querySelector('.jr-hero-title');
    check('winner title', title && title.textContent === 'Movie 7', title && title.textContent);

    // --- mathematical check: pointer must aim at the winner ---
    const ring = overlay.querySelector('.jr-ring');
    const angleRaw = ring.style.getPropertyValue('--jr-angle');
    const angle = parseFloat(angleRaw) || 0;
    const cards = ring.querySelectorAll('.jr-card');
    const step = 360 / cards.length;

    let winnerPos = -1;
    cards.forEach((c, i) => { if (c.dataset.id === 'item-7') winnerPos = i; });
    check('winner is in the ring', winnerPos >= 0);

    // Card i is at the front (0 effective deg) when (angle + i*step) ≡ 0 (mod 360)
    const effective = ((angle + winnerPos * step) % 360 + 360) % 360;
    const diff = Math.min(effective, 360 - effective);
    const winnerCardEl = cards[winnerPos];
    check('wheel stopped exactly on winner (0 effective deg and data-tier="0")',
        diff < 0.6 && winnerCardEl && winnerCardEl.dataset.tier === '0',
        'angle=' + angle.toFixed(3) + ' effective=' + effective.toFixed(3) + ' tier=' + (winnerCardEl && winnerCardEl.dataset.tier) + ' cards=' + cards.length);

    const ringImgs = Array.from(ring.querySelectorAll('img'));
    const allImgs = Array.from(overlay.querySelectorAll('img'));
    check('posters have no ApiKey or token in <img> URL',
        ringImgs.length > 0 && allImgs.every((i) => !/[?&]ApiKey=/i.test(i.src) && i.src.indexOf('FAKE-TOKEN') === -1),
        allImgs.map((i) => i.src).slice(0, 2).join(', '));

    // Result actions
    const actions = result.querySelectorAll('.jr-hero-actions .jr-btn');
    check('4 actions (Play / View details / Spin again / Exclude & re-spin)', actions.length === 4, 'got: ' + actions.length);

    actions[2].dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 3400));
    check('Spin again shows result again', w.document.getElementById('jr-result').dataset.show === 'true');

    // --- Stress test: winner must ALWAYS stop at front, even when pool is trimmed ---
    let stressOk = true;
    let stressDetail = '';
    for (let round = 0; round < 6; round++) {
        w.JellyRoulette.spin();
        await new Promise((r) => setTimeout(r, 3400));

        const ring2 = overlay.querySelector('.jr-ring');
        const cards2 = ring2.querySelectorAll('.jr-card');
        const step2 = 360 / cards2.length;
        const ang2 = parseFloat(ring2.style.getPropertyValue('--jr-angle')) || 0;
        const winnerCard = ring2.querySelector('.jr-card--winner');
        const pos = winnerCard ? Array.prototype.indexOf.call(cards2, winnerCard) : -1;
        const eff = ((ang2 + pos * step2) % 360 + 360) % 360;
        const d = Math.min(eff, 360 - eff);
        if (pos < 0 || d >= 0.6 || winnerCard.dataset.tier !== '0') {
            stressOk = false;
            stressDetail = 'round ' + round + ': pos=' + pos + ' cards=' + cards2.length +
                ' angle=' + ang2.toFixed(2) + ' eff=' + eff.toFixed(2) + ' tier=' + (winnerCard && winnerCard.dataset.tier);
            break;
        }
    }
    check('6 consecutive spins stop on winner (0 effective deg and data-tier="0")', stressOk, stressDetail);

    // --- Regression: non-trivial indices (not 0 or n/2), eager-load at index >= 8, and resize ---
    if (!mobile) {
        const origRandom = w.Math.random;
        const nonTrivialFractions = [0.15, 0.72, 0.91];
        let nonTrivialOk = true;
        let nonTrivialDetail = '';
        let eagerWinnerOk = true;
        let eagerDetail = '';
        for (const frac of nonTrivialFractions) {
            w.Math.random = () => frac;
            w.JellyRoulette.spin();
            await new Promise((r) => setTimeout(r, 3400));

            const r3 = overlay.querySelector('.jr-ring');
            const c3 = r3.querySelectorAll('.jr-card');
            const s3 = 360 / c3.length;
            const a3 = parseFloat(r3.style.getPropertyValue('--jr-angle')) || 0;
            const wc3 = r3.querySelector('.jr-card--winner');
            const p3 = wc3 ? Array.prototype.indexOf.call(c3, wc3) : -1;
            const eff3 = ((a3 + p3 * s3) % 360 + 360) % 360;
            const d3 = Math.min(eff3, 360 - eff3);
            const tier0Count = Array.from(c3).filter((c) => c.dataset.tier === '0').length;
            if (p3 < 0 || d3 >= 0.6 || !wc3 || wc3.dataset.tier !== '0' || tier0Count !== 1) {
                nonTrivialOk = false;
                nonTrivialDetail = 'frac=' + frac + ' pos=' + p3 + '/' + c3.length + ' eff=' + eff3.toFixed(2) + ' tier=' + (wc3 && wc3.dataset.tier) + ' tier0Count=' + tier0Count;
                break;
            }
            if (p3 >= 8) {
                const wImg = wc3.querySelector('img');
                if (!wImg || wImg.loading !== 'eager') {
                    eagerWinnerOk = false;
                    eagerDetail = 'pos=' + p3 + ' loading=' + (wImg && wImg.loading);
                }
            }
        }
        w.Math.random = origRandom;
        check('non-trivial indices align to 0 effective deg with unique data-tier="0"', nonTrivialOk, nonTrivialDetail);
        check('winner poster at index >= 8 uses loading="eager"', eagerWinnerOk, eagerDetail);

        // Resize preserves alignment and responsive scaling (mobile vs 1440p)
        w.innerWidth = 520;
        w.innerHeight = 700;
        w.dispatchEvent(new w.Event('resize'));
        await new Promise((r) => setTimeout(r, 240));
        const smallCardW = parseFloat(overlay.style.getPropertyValue('--jr-card-w')) || 0;
        const smallRadius = parseFloat(overlay.style.getPropertyValue('--jr-ring-radius')) || 0;

        w.innerWidth = 2560;
        w.innerHeight = 1440;
        w.dispatchEvent(new w.Event('resize'));
        await new Promise((r) => setTimeout(r, 240));
        const bigCardW = parseFloat(overlay.style.getPropertyValue('--jr-card-w')) || 0;
        const bigRadius = parseFloat(overlay.style.getPropertyValue('--jr-ring-radius')) || 0;
        const bigPerspective = parseFloat(overlay.style.getPropertyValue('--jr-perspective')) || 0;
        check('geometry scales with viewport (1440p > mobile)',
            bigCardW > smallCardW && bigRadius > smallRadius && bigPerspective >= 1200,
            'small=' + smallCardW + '/' + smallRadius + ' big=' + bigCardW + '/' + bigRadius + ' persp=' + bigPerspective);

        const rResize = overlay.querySelector('.jr-ring');
        const cResize = rResize.querySelectorAll('.jr-card');
        const wcResize = rResize.querySelector('.jr-card--winner');
        const pResize = wcResize ? Array.prototype.indexOf.call(cResize, wcResize) : -1;
        const aResize = parseFloat(rResize.style.getPropertyValue('--jr-angle')) || 0;
        const sResize = 360 / cResize.length;
        const effResize = ((aResize + pResize * sResize) % 360 + 360) % 360;
        const dResize = Math.min(effResize, 360 - effResize);
        check('resize keeps winner aligned at 0 deg and data-tier="0"',
            pResize >= 0 && dResize < 0.6 && wcResize.dataset.tier === '0',
            'pos=' + pResize + '/' + cResize.length + ' eff=' + effResize.toFixed(2));
        w.innerWidth = 1280;
        w.innerHeight = 800;

        // 4-corner star shower and automatic cleanup after animation
        w.JellyRoulette.spin();
        await new Promise((r) => setTimeout(r, 2550));
        const starBurstActive = overlay.querySelector('.jr-star-burst');
        const starCount = starBurstActive ? starBurstActive.querySelectorAll('.jr-star').length : 0;
        check('golden star shower at 4 corners on arrowhead strike',
            !!starBurstActive && starCount === 36, 'stars=' + starCount);

        await new Promise((r) => setTimeout(r, 2000));
        const starBurstAfter = overlay.querySelector('.jr-star-burst');
        const impactAfter = overlay.querySelector('.jr-impact-ring');
        check('automatic cleanup of stars and impact wave after animation',
            !starBurstAfter && !impactAfter);
    }

    // Close on ESC
    w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await new Promise((r) => setTimeout(r, 200));
    check('ESC closes overlay', w.document.getElementById('jr-overlay').dataset.open === 'false');

    const fab = w.document.getElementById('jr-fab');
    check('floating button (#jr-fab) is never created',
        !fab,
        'present=' + !!fab);

    // Do not close window: pending timers would fire callbacks against a torn-down document.
}

async function runGermanI18nCheck() {
    console.log('\n=== i18n: German (de-DE) ===');
    const dom = makeDom('mui', false);
    const w = dom.window;
    Object.defineProperty(w.Navigator.prototype, 'language', {
        get: function () { return 'de-DE'; },
        configurable: true
    });

    const deJson = fs.readFileSync(path.resolve(WEB, '..', 'translations', 'de.json'), 'utf8');
    w.fetch = async (url) => {
        if (String(url).indexOf('/Translations?lang=de') !== -1) {
            return { ok: true, status: 200, json: async () => JSON.parse(deJson) };
        }
        return { ok: false, status: 404, json: async () => ({}) };
    };

    w.eval(loaderSrc);
    await new Promise((r) => setTimeout(r, 400));
    w.eval(uiSrc);
    await new Promise((r) => setTimeout(r, 100));

    check('detected language is German (de)', w.JellyRoulette.i18n.lang === 'de', w.JellyRoulette.i18n.lang);

    w.JellyRoulette.open();
    await new Promise((r) => setTimeout(r, 300));

    const overlay = w.document.getElementById('jr-overlay');
    const spinBtn = overlay && overlay.querySelector('.jr-spin');
    const chips = overlay ? overlay.querySelectorAll('.jr-chip') : [];
    check('spin button in German (Drehen!)',
        !!spinBtn && /Drehen!/.test(spinBtn.textContent),
        spinBtn && spinBtn.textContent);
    check('genre translated to German (Komödie)',
        chips.length > 2 && /Komödie/.test(chips[2].textContent),
        chips[2] && chips[2].textContent);
}

(async () => {
    await run('legacy', false);
    await run('mui', false);
    await run('legacy', true);
    await runGermanI18nCheck();
    await runHeaderPlacementRegressionCheck();
    await runExtraFiltersAndExclusionCheck();
    await runConfigPageLocalizationCheck();

    console.log('\n' + (failures === 0 ? 'ALL OK' : failures + ' FAILURES'));
    process.exit(failures === 0 ? 0 : 1);
})();

async function runExtraFiltersAndExclusionCheck() {
    console.log('\n=== Extra Filters & Session Exclusion ===');
    const dom = makeDom('mui', false);
    const w = dom.window;

    w.eval(loaderSrc);
    await new Promise((r) => setTimeout(r, 400));
    w.eval(uiSrc);
    await new Promise((r) => setTimeout(r, 100));

    w.JellyRoulette.open();
    await new Promise((r) => setTimeout(r, 300));

    const overlay = w.document.getElementById('jr-overlay');
    const runtimeSel = overlay.querySelector('#jr-filter-runtime');
    const decadeSel = overlay.querySelector('#jr-filter-decade');
    const ratingSel = overlay.querySelector('#jr-filter-rating');
    check('extra filter selects rendered', !!runtimeSel && !!decadeSel && !!ratingSel);

    runtimeSel.value = '120';
    runtimeSel.dispatchEvent(new w.Event('change', { bubbles: true }));
    decadeSel.value = '2010s';
    decadeSel.dispatchEvent(new w.Event('change', { bubbles: true }));
    ratingSel.value = '7';
    ratingSel.dispatchEvent(new w.Event('change', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 350));

    w.JellyRoulette.spin();
    await new Promise((r) => setTimeout(r, 3400));

    const spinCall = w.__calls.filter((c) => c.indexOf('/Spin') !== -1).pop() || '';
    check('spin includes maxRuntimeMinutes=120', /maxRuntimeMinutes=120/.test(spinCall), spinCall);
    check('spin includes minYear=2010&maxYear=2019', /minYear=2010/.test(spinCall) && /maxYear=2019/.test(spinCall), spinCall);
    check('spin includes minRating=7', /minRating=7/.test(spinCall), spinCall);

    const excludeBtn = overlay.querySelector('.jr-btn-exclude');
    check('exclude & re-spin button present on winner card', !!excludeBtn);
    excludeBtn.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 3400));

    check('item-7 added to session excludedIds', w.JellyRoulette.state.excludedIds.indexOf('item-7') !== -1);
    const excludeSpinCall = w.__calls.filter((c) => c.indexOf('/Spin') !== -1).pop() || '';
    check('re-spin sends excludeIds=item-7', /excludeIds=item-7/.test(excludeSpinCall), excludeSpinCall);

    const ringCards = Array.from(overlay.querySelectorAll('.jr-ring .jr-card'));
    check('excluded item-7 is skipped in the wheel', ringCards.every((c) => c.dataset.id !== 'item-7'));

    // Edge case: all matching titles excluded
    w.__forceEmptySpin = true;
    w.JellyRoulette.spin();
    await new Promise((r) => setTimeout(r, 1200));

    const notice = overlay.querySelector('.jr-notice');
    const resetBtn = notice && notice.querySelector('.jr-btn-primary');
    check('all-excluded notice shown with reset button',
        !!notice && notice.dataset.show === 'true' && !!resetBtn);

    w.__forceEmptySpin = false;
    resetBtn.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 3400));
    check('reset button clears excludedIds and spins again',
        w.JellyRoulette.state.excludedIds.length === 0 &&
        w.document.getElementById('jr-result').dataset.show === 'true');
}

async function runConfigPageLocalizationCheck() {
    console.log('\n=== configPage.html Localization ===');
    const configHtml = fs.readFileSync(
        path.resolve(WEB, '..', 'Configuration', 'configPage.html'),
        'utf8'
    );
    const translationsDir = path.resolve(WEB, '..', 'translations');
    const dicts = {
        en: JSON.parse(fs.readFileSync(path.join(translationsDir, 'en.json'), 'utf8')),
        de: JSON.parse(fs.readFileSync(path.join(translationsDir, 'de.json'), 'utf8')),
        es: JSON.parse(fs.readFileSync(path.join(translationsDir, 'es.json'), 'utf8'))
    };

    for (const [browserLang, expectedLang] of [['de-DE', 'de'], ['es-ES', 'es'], ['fr-FR', 'en']]) {
        const dom = new JSDOM(configHtml, {
            url: 'http://jellyfin.local/web/configurationpage?name=JellyRoulette',
            runScripts: 'dangerously'
        });
        const w = dom.window;
        Object.defineProperty(w.Navigator.prototype, 'language', {
            get: function () { return browserLang; },
            configurable: true
        });
        w.Dashboard = {
            showLoadingMsg() {},
            hideLoadingMsg() {},
            processPluginConfigurationUpdateResult() {}
        };
        w.ApiClient = {
            accessToken: () => 'FAKE-TOKEN',
            getUrl: (p) => 'http://jellyfin.local/' + p,
            getPluginConfiguration: async () => ({
                EnableUiInjection: true,
                DefaultMediaType: 'both',
                DefaultUnwatchedOnly: false,
                SpinDurationMs: 4200,
                WheelCandidates: 28,
                MaxGenreChips: 40
            }),
            updatePluginConfiguration: async () => ({})
        };
        w.fetch = async (url) => {
            const u = new URL(url, 'http://jellyfin.local');
            if (u.pathname.endsWith('/Translations')) {
                const lang = u.searchParams.get('lang') || 'en';
                const payload = dicts[lang] || dicts.en;
                return { ok: true, status: 200, json: async () => payload };
            }
            if (u.pathname.endsWith('/Info')) {
                return { ok: true, status: 200, json: async () => ({ version: '1.2.3' }) };
            }
            return { ok: false, status: 404, json: async () => ({}) };
        };

        const page = w.document.getElementById('JellyRouletteConfigPage');
        page.dispatchEvent(new w.Event('pageshow'));
        await new Promise((r) => setTimeout(r, 100));

        const saveText = w.document.querySelector('button[type="submit"] span').textContent;
        const showUiText = w.document.querySelector('[data-i18n="show_in_ui"]').textContent;
        const mediaBothText = w.document.querySelector('option[value="both"]').textContent;

        check('configPage (' + browserLang + ' -> ' + expectedLang + ') localizes save button',
            saveText === dicts[expectedLang].save, saveText);
        check('configPage (' + browserLang + ' -> ' + expectedLang + ') localizes labels & options',
            showUiText === dicts[expectedLang].show_in_ui && mediaBothText === dicts[expectedLang].media_both,
            showUiText + ' / ' + mediaBothText);
    }
}

async function runHeaderPlacementRegressionCheck() {
    console.log('\n=== Header Dice Button Placement Regression ===');

    function bootDom(html) {
        const dom = new JSDOM('<!DOCTYPE html><html><head></head><body>' + html + '</body></html>', {
            url: 'http://jellyfin.local/web/index.html',
            pretendToBeVisual: true,
            runScripts: 'outside-only'
        });
        dom.window.ApiClient = {
            accessToken: () => 'tok',
            getUserId: () => 'u1',
            serverAddress: () => 'http://jellyfin.local'
        };
        dom.window.eval(loaderSrc);
        return dom;
    }

    // 1. Legacy header: dice button must be the leftmost icon in .headerRight (before SyncPlay/Cast/Search/User)
    {
        const dom = bootDom(
            '<div class="skinHeader">' +
            '  <div class="headerLeft"><button class="headerButton mainDrawerButton"></button><a class="pageTitleWithLogo" href="#/home"></a></div>' +
            '  <div class="headerRight">' +
            '    <button class="headerButton headerSyncPlayButton"></button>' +
            '    <button class="headerButton headerCastButton"></button>' +
            '    <button class="headerButton headerSearchButton"></button>' +
            '    <button class="headerButton headerUserButton"></button>' +
            '  </div>' +
            '</div>'
        );
        await new Promise((r) => setTimeout(r, 350));
        const right = dom.window.document.querySelector('.headerRight');
        const btn = dom.window.document.querySelector('.jr-header-button');
        check('legacy header places dice button as leftmost icon of .headerRight',
            !!btn && right.firstElementChild === btn,
            right && right.firstElementChild && right.firstElementChild.className);
    }

    // 2. MUI Toolbar with single right-side action Stack: dice button must be leftmost in that right-side group
    {
        const dom = bootDom(
            '<header class="MuiAppBar-root"><div class="MuiToolbar-root">' +
            '  <button class="MuiIconButton-root menu" aria-label="Menu"></button>' +
            '  <a href="#/home"><img src="logo.png" alt="Jellyfin" /></a>' +
            '  <div class="MuiBox-root spacer"></div>' +
            '  <div class="MuiStack-root rightActions">' +
            '    <button class="MuiIconButton-root castBtn"></button>' +
            '    <button class="MuiIconButton-root searchBtn"></button>' +
            '    <button class="MuiIconButton-root userBtn"></button>' +
            '  </div>' +
            '</div></header>'
        );
        await new Promise((r) => setTimeout(r, 350));
        const rightActions = dom.window.document.querySelector('.rightActions');
        const btn = dom.window.document.querySelector('.jr-header-button');
        check('MUI toolbar places dice button as leftmost icon of right-side action group',
            !!btn && rightActions.firstElementChild === btn,
            rightActions && rightActions.firstElementChild && rightActions.firstElementChild.className);
    }

    // 3. Partial MUI Toolbar with only menu + brand logo: dice button must NEVER be inserted left of Jellyfin logo
    {
        const dom = bootDom(
            '<header class="MuiAppBar-root"><div class="MuiToolbar-root">' +
            '  <button class="MuiIconButton-root menu" aria-label="Menu"></button>' +
            '  <a class="brandLogo" href="#/home"><img src="logo.png" alt="Jellyfin" /></a>' +
            '</div></header>'
        );
        await new Promise((r) => setTimeout(r, 350));
        const toolbar = dom.window.document.querySelector('.MuiToolbar-root');
        const logo = toolbar.querySelector('.brandLogo');
        const btnInToolbar = toolbar.querySelector('.jr-header-button');
        const fab = dom.window.document.getElementById('jr-fab');
        check('MUI partial toolbar never inserts dice button to the left of Jellyfin logo',
            !btnInToolbar && logo.previousElementSibling.classList.contains('menu'),
            btnInToolbar ? 'unexpected button in toolbar' : 'ok');
        check('header fallback never creates floating button (#jr-fab)',
            !fab,
            fab ? 'unexpected #jr-fab' : 'ok');
    }
}
