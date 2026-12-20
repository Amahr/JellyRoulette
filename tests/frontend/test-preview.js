/**
 * Loads docs/preview.html in a simulated DOM (jsdom) with local assets
 * and verifies that the demo works end-to-end with no console errors.
 */
const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');

const PREVIEW = path.resolve(__dirname, '..', '..', 'docs', 'preview.html');

let failures = 0;
function check(name, cond, extra) {
    if (cond) console.log('  ✓ ' + name);
    else { failures++; console.log('  ✗ ' + name + (extra ? '  -> ' + extra : '')); }
}

(async () => {
    const errors = [];
    const vc = new VirtualConsole();
    vc.on('jsdomError', (e) => errors.push('jsdomError: ' + (e && e.message)));
    vc.on('error', (...a) => errors.push('console.error: ' + a.join(' ')));
    vc.on('warn', (...a) => { /* ignored warnings */ });

    const dom = await JSDOM.fromFile(PREVIEW, {
        runScripts: 'dangerously',
        resources: 'usable',
        pretendToBeVisual: true,
        virtualConsole: vc
    });

    const w = dom.window;
    await new Promise((r) => setTimeout(r, 2500));

    console.log('\n=== docs/preview.html ===');
    check('no JS errors on load', errors.length === 0, errors.join(' | '));
    check('plugin CSS linked', !!w.document.querySelector('link[href*="roulette.css"]'));
    check('mock ApiClient present', typeof w.ApiClient === 'object' && typeof w.ApiClient.ajax === 'function');
    check('roulette.js loaded', !!(w.JellyRoulette && w.JellyRoulette.uiLoaded));

    const overlay = w.document.getElementById('jr-overlay');
    check('roulette opened automatically', !!overlay && overlay.dataset.open === 'true');
    const pointerSvg = overlay && overlay.querySelector('.jr-pointer svg.jr-arrowhead-svg');
    check('golden arrowhead SVG pointer in preview', !!pointerSvg);

    await new Promise((r) => setTimeout(r, 900));
    const chips = overlay ? overlay.querySelectorAll('.jr-chip').length : 0;
    check('mock genres rendered', chips > 5, 'chips=' + chips);

    const cards = overlay ? overlay.querySelectorAll('.jr-card').length : 0;
    check('ring populated with posters', cards >= 6, 'cards=' + cards);

    const imgs = overlay ? overlay.querySelectorAll('.jr-card img') : [];
    check('SVG posters generated', imgs.length > 0 && /^data:image\/svg/.test(imgs[0].src),
        imgs.length ? imgs[0].src.slice(0, 40) : 'no images');

    // Full spin using the simulator
    w.JellyRoulette.spin();
    await new Promise((r) => setTimeout(r, 6500));

    const result = w.document.getElementById('jr-result');
    check('spin shows a winner', result && result.dataset.show === 'true');
    const title = result ? result.querySelector('.jr-hero-title') : null;
    check('winner title visible', !!(title && title.textContent.length > 2), title && title.textContent);

    const ring = overlay.querySelector('.jr-ring');
    const winnerCard = ring.querySelector('.jr-card--winner');
    const all = ring.querySelectorAll('.jr-card');
    const step = 360 / all.length;
    const pos = winnerCard ? Array.prototype.indexOf.call(all, winnerCard) : -1;
    const ang = parseFloat(ring.style.getPropertyValue('--jr-angle')) || 0;
    const eff = ((ang + pos * step) % 360 + 360) % 360;
    const diff = Math.min(eff, 360 - eff);
    check('exact stop on winner (demo)', pos >= 0 && diff < 0.6 && winnerCard.dataset.tier === '0',
        'pos=' + pos + ' ang=' + ang.toFixed(2) + ' eff=' + eff.toFixed(2) + ' tier=' + (winnerCard && winnerCard.dataset.tier));

    await new Promise((r) => setTimeout(r, 1500));
    check('star shower cleanup in preview', !overlay.querySelector('.jr-star-burst'));

    check('no errors after spin', errors.length === 0, errors.join(' | '));

    console.log('\n' + (failures === 0 ? 'PREVIEW OK' : failures + ' FAILURES'));
    process.exit(failures === 0 ? 0 : 1);
})();
