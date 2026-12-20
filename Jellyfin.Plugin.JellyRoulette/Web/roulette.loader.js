/* =========================================================================
   JellyRoulette — loader.js
   =========================================================================
   This is the ONLY file the middleware injects into /web/index.html
   (as <script defer src=".../JellyRoulette/loader.js">).

   Its job is small and intentionally boring:
     1. Detect the plugin base URL (to support subpath installations, e.g.
        https://srv/jellyfin/web/).
     2. Inject the stylesheet.
     3. Wait for an active user session (do nothing on the login screen,
        where ApiClient does not exist).
     4. Lazy-load roulette.js (deferred so it never slows Jellyfin startup).
     5. Insert entry points (header button / drawer link / floating button)
        and re-insert them whenever React re-renders the DOM.

   Everything is wrapped in an IIFE with try/catch: if anything fails,
   Jellyfin continues working exactly as it would without the plugin.
   ========================================================================= */
(function () {
    'use strict';

    /* Idempotency guard: if the script is somehow loaded twice, exit. */
    if (window.__jellyRouletteBooted) {
        return;
    }
    window.__jellyRouletteBooted = true;

    var LOG_PREFIX = '[JellyRoulette]';

    /* ------------------------------------------------------------------
       1) Plugin base URL
       ------------------------------------------------------------------ */
    function detectBase() {
        // currentScript is available during execution of classic scripts (including defer).
        var src = document.currentScript && document.currentScript.src;

        if (!src) {
            var all = document.getElementsByTagName('script');
            for (var i = all.length - 1; i >= 0; i--) {
                if (all[i].src && all[i].src.indexOf('/JellyRoulette/loader.js') !== -1) {
                    src = all[i].src;
                    break;
                }
            }
        }

        if (src) {
            // The middleware builds the URL as /JellyRoulette/loader.js?v=<plugin version>,
            // so we extract the exact version here without waiting for /Info. This avoids
            // a race where CSS and JS would be requested with ?v=1 and then ?v=1.0.1.
            var m = /[?&]v=([^&#]+)/.exec(src);
            if (m) {
                try { JR_VERSION_FROM_URL = decodeURIComponent(m[1]); } catch (e) { /* ignorable */ }
            }
            // Strip "/loader.js" (and ?v=x.y.z) to keep the base folder.
            return src.split('?')[0].replace(/\/loader\.js$/, '');
        }

        // Fallback: same origin/base path as the web client + /JellyRoulette
        var loc = window.location;
        var pathBase = loc.pathname.replace(/\/web\/?(index\.html)?$/, '');
        return loc.origin + pathBase + '/JellyRoulette';
    }

    var JR_VERSION_FROM_URL = null;
    var BASE = detectBase();

    /* Shared namespace with roulette.js */
    var JR = (window.JellyRoulette = window.JellyRoulette || {});
    JR.base = BASE;
    JR.ready = JR.ready || false;
    // Exact plugin version comes from our own URL (?v=), set by the middleware.
    // Used as cache-buster for roulette.css and roulette.js.
    JR.version = JR_VERSION_FROM_URL || JR.version || '1';

    /* ------------------------------------------------------------------
       2) Minimal utilities
       ------------------------------------------------------------------ */
    function log() {
        if (window.console && console.info) {
            console.info.apply(console, [LOG_PREFIX].concat([].slice.call(arguments)));
        }
    }

    function warn() {
        if (window.console && console.warn) {
            console.warn.apply(console, [LOG_PREFIX].concat([].slice.call(arguments)));
        }
    }

    /** Returns Jellyfin's ApiClient if available, or null. */
    function apiClient() {
        if (window.ApiClient && typeof window.ApiClient.accessToken === 'function') {
            return window.ApiClient;
        }
        var sc = window.ServerConnections;
        if (sc && typeof sc.currentApiClient === 'function') {
            try {
                return sc.currentApiClient();
            } catch (e) {
                return null;
            }
        }
        return null;
    }

    /** Is a user session active? */
    function isLoggedIn() {
        var c = apiClient();
        if (!c) {
            return false;
        }
        try {
            return !!c.accessToken();
        } catch (e) {
            return false;
        }
    }

    JR.getApiClient = apiClient;

    /* ------------------------------------------------------------------
       3) CSS injection (once)
       ------------------------------------------------------------------ */
    function injectStyles() {
        if (document.getElementById('jr-styles')) {
            return;
        }
        var link = document.createElement('link');
        link.id = 'jr-styles';
        link.rel = 'stylesheet';
        link.type = 'text/css';
        link.href = BASE + '/roulette.css?v=' + encodeURIComponent(JR.version || '1');
        // CSS is non-blocking and independent of Jellyfin's script load order.
        (document.head || document.documentElement).appendChild(link);
    }

    /* ------------------------------------------------------------------
       4) Lazy loading of the UI (roulette.js)
       ------------------------------------------------------------------ */
    var uiLoading = false;

    function loadUi(callback) {
        if (JR.uiLoaded) {
            if (callback) callback();
            return;
        }
        if (uiLoading) {
            return;
        }
        uiLoading = true;

        var s = document.createElement('script');
        s.src = BASE + '/roulette.js?v=' + encodeURIComponent(JR.version || '1');
        s.async = true;
        s.onload = function () {
            JR.uiLoaded = true;
            uiLoading = false;
            log('UI loaded');
            if (callback) callback();
        };
        s.onerror = function () {
            uiLoading = false;
            warn('failed to load roulette.js from', s.src);
        };
        document.body.appendChild(s);
    }

    JR.ensureUi = function (callback) {
        loadUi(callback);
    };

    /* ------------------------------------------------------------------
       5) Jellyfin UI entry points
       ------------------------------------------------------------------
       Jellyfin 12 has two layouts coexisting:
         · "modern" (React + MUI) -> <header class="MuiAppBar-root"> .MuiToolbar-root
         · "legacy"               -> <div class="skinHeader"> .headerRight
       We try both and use whichever exists. A MutationObserver re-applies
       them whenever React replaces the DOM.
       ------------------------------------------------------------------ */

    var DICE_SVG =
        '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" aria-hidden="true">' +
        '<rect x="3" y="3" width="18" height="18" rx="4" fill="currentColor" opacity=".18"/>' +
        '<rect x="3" y="3" width="18" height="18" rx="4" stroke="currentColor" stroke-width="1.7"/>' +
        '<circle cx="8.5" cy="8.5" r="1.6" fill="currentColor"/>' +
        '<circle cx="15.5" cy="15.5" r="1.6" fill="currentColor"/>' +
        '<circle cx="12" cy="12" r="1.6" fill="currentColor"/>' +
        '</svg>';

    var entryPoints = [];

    function openRoulette() {
        loadUi(function () {
            if (JR.open) {
                JR.open();
            }
        });
    }

    JR.openFromAnywhere = openRoulette;

    /** Creates a header button matching the native look of each layout. */
    function makeHeaderButton(kind) {
        var btn = null;

        if (kind === 'legacy') {
            // In the legacy layout Jellyfin uses <button is="paper-icon-button-light">,
            // a customized built-in element. If supported, create it that way so it
            // inherits the exact same hover/focus styling as the other buttons.
            try {
                btn = document.createElement('button', { is: 'paper-icon-button-light' });
            } catch (e) {
                btn = null;
            }
        }

        if (!btn) {
            btn = document.createElement('button');
        }

        btn.type = 'button';
        if (kind === 'legacy') {
            btn.classList.add('jr-header-button', 'headerButton', 'headerButtonRight', 'jr-root');
        } else {
            btn.classList.add(
                'jr-header-button',
                'jr-mui-button',
                'MuiButtonBase-root',
                'MuiIconButton-root',
                'MuiIconButton-colorInherit',
                'MuiIconButton-sizeLarge',
                'jr-root'
            );
        }
        btn.setAttribute('aria-label', 'JellyRoulette');
        btn.title = 'JellyRoulette — What should we watch today?';
        btn.innerHTML = DICE_SVG;

        btn.addEventListener('click', function (ev) {
            ev.preventDefault();
            ev.stopPropagation();
            openRoulette();
        });

        return btn;
    }

    /** Floating action button (universal fallback, especially on mobile). */
    function makeFab() {
        var fab = document.createElement('button');
        fab.type = 'button';
        fab.className = 'jr-fab jr-root';
        fab.id = 'jr-fab';
        fab.setAttribute('aria-label', 'Open JellyRoulette');
        fab.title = 'JellyRoulette';
        fab.innerHTML = DICE_SVG;
        fab.addEventListener('click', openRoulette);
        return fab;
    }

    /** Link for the legacy navigation drawer. */
    function makeDrawerLink() {
        var a = document.createElement('a');
        a.className = 'navMenuOption lnkMediaFolder jr-drawer-link jr-root';
        a.href = '#';
        a.innerHTML =
            '<span class="material-icons navMenuOptionIcon casino" aria-hidden="true"></span>' +
            '<span class="navMenuOptionText">JellyRoulette</span>';
        a.addEventListener('click', function (ev) {
            ev.preventDefault();
            openRoulette();
            // Close the drawer like a native link would.
            var closeBtn = document.querySelector('.mainDrawer .btnCloseDrawer');
            if (closeBtn) closeBtn.click();
            document.body.classList.remove('drawer-open');
        });
        return a;
    }

    function isLeftOrBrandElement(node) {
        if (!node || node.nodeType !== 1) return true;
        if (node.tagName === 'BUTTON' || node.tagName === 'A') return true;
        if (node.matches('.nav, nav, .menu, .headerLeft, .pageTitleWithLogo')) return true;
        return node.querySelector('img, .pageTitleWithLogo, a[href="#/home"], a[href*="home"]') !== null;
    }

    /**
     * A "recipe" describes how to find an anchor and where to insert our element.
     * Every recipe is idempotent: if our element is already present, nothing changes.
     */
    var recipes = [
        {
            // Modern layout (MUI) -> leftmost icon of the right-side toolbar action group
            id: 'mui-toolbar',
            find: function () {
                var toolbar = document.querySelector('.MuiAppBar-root .MuiToolbar-root');
                if (!toolbar) return null;
                var kids = toolbar.children;
                if (kids.length < 2) return null;

                var last = kids[kids.length - 1];
                var prev = kids.length >= 3 ? kids[kids.length - 2] : null;

                if (!isLeftOrBrandElement(last) && last.querySelectorAll('button, [role="button"]').length >= 2) {
                    return { anchor: last, scope: toolbar, first: true };
                }
                if (prev && !isLeftOrBrandElement(prev)) {
                    return { anchor: prev, scope: toolbar, first: true };
                }
                if (!isLeftOrBrandElement(last)) {
                    return { anchor: last, scope: toolbar, first: true };
                }
                return null;
            },
            create: function () { return makeHeaderButton('mui'); }
        },
        {
            // Legacy layout -> leftmost icon of .headerRight
            id: 'legacy-header',
            find: function () {
                var header = document.querySelector('.skinHeader');
                var right = header && header.querySelector('.headerRight');
                if (!right) return null;
                return { anchor: right, scope: header, first: true };
            },
            create: function () { return makeHeaderButton('legacy'); }
        },
        {
            // Legacy navigation drawer
            id: 'legacy-drawer',
            find: function () {
                var drawer = document.querySelector('.mainDrawer .drawerContent, .mainDrawer');
                if (!drawer) return null;
                var home = drawer.querySelector('.navMenuOption[href="#/home"]');
                if (!home || !home.parentNode) return null;
                return { anchor: home.parentNode, after: home };
            },
            create: makeDrawerLink
        },
        {
            // Modern drawer (only rendered on small screens)
            id: 'mui-drawer',
            find: function () {
                var list = document.querySelector('.MuiDrawer-root .MuiList-root');
                if (!list) return null;
                return { anchor: list, last: true };
            },
            create: function () {
                var a = makeDrawerLink();
                a.className = 'navMenuOption jr-drawer-link jr-root MuiButtonBase-root MuiListItemButton-root';
                return a;
            }
        }
    ];

    function applyRecipes() {
        var placedAny = false;
        entryPoints = entryPoints.filter(function (node) { return node && node.isConnected; });

        for (var i = 0; i < recipes.length; i++) {
            var recipe = recipes[i];
            try {
                var found = recipe.find();
                if (!found || !found.anchor || !found.anchor.isConnected) {
                    continue;
                }

                var scope = found.scope || found.anchor;
                var existing = scope.querySelector('.jr-header-button, .jr-drawer-link');
                if (existing) {
                    placedAny = true;
                    continue;
                }

                var el = recipe.create();
                if (found.before && found.before.parentNode === found.anchor) {
                    found.anchor.insertBefore(el, found.before);
                } else if (found.after && found.after.nextSibling) {
                    found.anchor.insertBefore(el, found.after.nextSibling);
                } else if (found.after) {
                    found.anchor.appendChild(el);
                } else if (found.first) {
                    found.anchor.insertBefore(el, found.anchor.firstChild);
                } else if (found.last) {
                    found.anchor.appendChild(el);
                } else {
                    found.anchor.appendChild(el);
                }

                entryPoints.push(el);
                placedAny = true;
            } catch (e) {
                warn('failed to inject entry point', recipe.id, e);
            }
        }

        return placedAny;
    }

    function ensureFab(force) {
        // JR.config comes from GET /JellyRoulette/Info ("Floating button" setting).
        var mode = (JR.config && JR.config.floatingButton) || 'Auto';
        if (force === true) {
            mode = 'Always';
        }
        if (mode === 'Never') {
            var fab0 = document.getElementById('jr-fab');
            if (fab0 && fab0.parentNode) {
                fab0.parentNode.removeChild(fab0);
            }
            return;
        }

        if (document.getElementById('jr-fab')) {
            return;
        }

        if (mode === 'Auto') {
            // On small screens the FAB is the most convenient entry point; on desktop
            // we only show it if we could not place the button in the header.
            var isSmall = window.matchMedia && window.matchMedia('(max-width: 700px)').matches;
            if (!isSmall && entryPoints.length > 0) {
                return;
            }
        }

        document.body.appendChild(makeFab());
    }

    /* Observer: React rebuilds the header on navigation, so we re-apply.
       Uses childList + subtree throttled with rAF to avoid wasting CPU. */
    var pending = false;
    var scheduled = false;

    function scheduleApply() {
        pending = true;
        if (scheduled) return;
        scheduled = true;
        window.requestAnimationFrame(function () {
            scheduled = false;
            if (!pending) return;
            pending = false;
            // Cheap guard: if the document is no longer usable (e.g. mid-navigation), skip.
            if (!document || !document.body || !document.body.isConnected) return;
            try {
                applyRecipes();
                ensureFab();
            } catch (e) {
                /* never break the web UI */
            }
        });
    }

    var observer = null;

    function startObserving() {
        if (observer) return;
        try {
            observer = new MutationObserver(scheduleApply);
            observer.observe(document.body, { childList: true, subtree: true });
        } catch (e) {
            warn('MutationObserver unavailable', e);
        }
    }

    /* ------------------------------------------------------------------
       6) Keyboard shortcut (Ctrl/⌘ + Shift + J)
       ------------------------------------------------------------------ */
    function bindShortcut() {
        document.addEventListener('keydown', function (ev) {
            // Do not hijack shortcuts inside text inputs.
            var t = ev.target;
            if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) {
                return;
            }
            if ((ev.ctrlKey || ev.metaKey) && ev.shiftKey && (ev.key === 'J' || ev.key === 'j')) {
                ev.preventDefault();
                openRoulette();
            }
        }, true);
    }

    /* ------------------------------------------------------------------
       7) Boot
       ------------------------------------------------------------------ */
    function boot() {
        injectStyles();
        startObserving();
        bindShortcut();

        var ok = applyRecipes();
        ensureFab(false);

        if (!ok) {
            // No known header found (e.g. a heavily customized theme):
            // the FAB guarantees the plugin remains accessible.
            ensureFab(true);
        }

        // Cheap periodic refresh in case React takes a moment to mount the header.
        var tries = 0;
        var timer = window.setInterval(function () {
            tries++;
            applyRecipes();
            ensureFab();
            if (tries > 12) {
                window.clearInterval(timer);
            }
        }, 500);

        // Preload the UI while the browser is idle so opening the roulette
        // is instant without penalizing Jellyfin startup.
        var prewarm = function () { loadUi(null); };
        if (window.requestIdleCallback) {
            window.requestIdleCallback(prewarm, { timeout: 6000 });
        } else {
            window.setTimeout(prewarm, 4000);
        }

        loadConfig();

        log('ready. Shortcut: Ctrl/Cmd + Shift + J');
    }

    /**
     * Fetches plugin settings from the server so changes made in
     * Dashboard -> Plugins -> JellyRoulette take effect without rebuilding.
     */
    function loadConfig() {
        var c = apiClient();
        if (!c || typeof c.ajax !== 'function') {
            return;
        }

        c.ajax({
            type: 'GET',
            url: BASE + '/Info',
            dataType: 'json'
        }).then(function (info) {
            if (!info) return;
            JR.config = {
                floatingButton: info.ui ? (info.ui.floatingButton || 'Auto') : 'Auto',
                spinDurationMs: info.ui ? info.ui.spinDurationMs : 4200,
                candidates: info.ui ? info.ui.candidates : 28,
                defaults: info.defaults || null
            };
            JR.version = info.version || JR.version;
            applyRecipes();
            ensureFab();
        }).catch(function (err) {
            warn('failed to read plugin settings', err);
        });
    }

    function waitForSession() {
        if (isLoggedIn()) {
            boot();
            return;
        }

        // Listen for Jellyfin's sign-in event if available...
        var sc = window.ServerConnections;
        if (window.Events && sc && window.Events.on) {
            try {
                window.Events.on(sc, 'localusersignedin', function () {
                    window.setTimeout(boot, 250);
                });
            } catch (e) { /* ignorable */ }
        }

        // ...and also poll just in case (the login screen may not emit events
        // if the user already had a saved session).
        var attempts = 0;
        var poll = window.setInterval(function () {
            attempts++;
            if (isLoggedIn()) {
                window.clearInterval(poll);
                boot();
            } else if (attempts > 600) {
                // ~5 minutes with no session: stop polling.
                window.clearInterval(poll);
            }
        }, 500);
    }

    try {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', waitForSession);
        } else {
            waitForSession();
        }
    } catch (e) {
        warn('error during startup', e);
    }
})();
