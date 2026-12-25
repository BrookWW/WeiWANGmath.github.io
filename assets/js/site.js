(() => {
    'use strict';

    const root = document.documentElement;
    const body = document.body;
    const themeButton = document.getElementById('blog-theme-toggle');
    const menuButton = document.getElementById('blog-menu-toggle');
    const navigation = document.getElementById('blog-nav');
    const mobileQuery = window.matchMedia('(max-width: 900px)');

    body.classList.add('interactive');

    function setTheme(theme, persist = true) {
        const dark = theme === 'dark';
        root.dataset.theme = dark ? 'dark' : 'light';
        if (themeButton) {
            const label = dark ? 'Switch to light mode' : 'Switch to dark mode';
            themeButton.setAttribute('aria-label', label);
            themeButton.title = label;
        }
        const themeColor = document.querySelector('meta[name="theme-color"]');
        if (themeColor) themeColor.content = dark ? '#0e192d' : '#ffffff';
        if (persist) {
            try { localStorage.setItem('theme', dark ? 'dark' : 'light'); } catch (_) {}
        }
    }

    let savedTheme;
    try { savedTheme = localStorage.getItem('theme'); } catch (_) {}
    setTheme(savedTheme === 'dark' || savedTheme === 'light' ? savedTheme : root.dataset.theme, false);
    themeButton?.addEventListener('click', () => setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark'));
    window.addEventListener('storage', event => {
        if (event.key === 'theme' && (event.newValue === 'light' || event.newValue === 'dark')) setTheme(event.newValue, false);
    });

    function closeMenu(restoreFocus = false) {
        navigation?.classList.remove('is-open');
        menuButton?.setAttribute('aria-expanded', 'false');
        menuButton?.setAttribute('aria-label', 'Open navigation');
        if (restoreFocus) menuButton?.focus();
    }

    menuButton?.addEventListener('click', event => {
        const open = menuButton.getAttribute('aria-expanded') !== 'true';
        if (open) closeSiteSearch();
        navigation?.classList.toggle('is-open', open);
        menuButton.setAttribute('aria-expanded', String(open));
        menuButton.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
        if (open && !event.detail) navigation.querySelector('a')?.focus();
    });
    navigation?.addEventListener('click', event => {
        if (event.target.closest('a')) closeMenu();
    });
    document.addEventListener('click', event => {
        if (navigation?.classList.contains('is-open') && !event.target.closest('.blog-header')) closeMenu();
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && navigation?.classList.contains('is-open')) closeMenu(true);
    });
    mobileQuery.addEventListener('change', event => {
        if (!event.matches) closeMenu();
    });

    const siteSearchArea = document.querySelector('.blog-search-area[data-search-source]');
    const siteSearchToggle = document.getElementById('blog-search-toggle');
    const siteSearchShell = document.getElementById('blog-search-shell');
    const siteSearchInput = document.getElementById('blog-site-search');
    const siteSearchResults = document.getElementById('blog-search-results');
    const siteSearchStatus = document.getElementById('blog-search-status');
    const sectionLabels = {
        'home-page': ['home', 'Home'],
        'cv-page': ['cv', 'Curriculum Vitae'],
        'research-page': ['research', 'Research'],
        'teaching-page': ['teaching', 'Teaching'],
        'talks-page': ['talks', 'Talks'],
        'notes-page': ['notes', 'Notes']
    };
    const contentSelector = [
        '.introduction p', '.profile-grid p', '.page-section h2', '.page-section h3',
        '.research-topics p', '.collaborator-list', '.cv-entry', '.paper-list li',
        '.teaching-table tbody tr', '.note-card', '.event-item', '.download-panel'
    ].join(', ');

    // A blog page and the live homepage must resolve a result to the same anchor.
    function searchItems(source) {
        const items = [];
        for (const main of source.querySelectorAll('main.searchable')) {
            const [route, label] = sectionLabels[main.id];
            main.querySelectorAll(contentSelector).forEach((node, index) => {
                if (!node.id) node.id = route + '-entry-' + index;
                const caption = node.closest('table')?.caption?.textContent;
                const value = [caption, node.textContent].filter(Boolean).join(' · ').replace(/\s+/g, ' ').trim();
                const references = [...node.querySelectorAll('a[href*="doi.org/"], a[href*="arxiv.org/"]')]
                    .map(link => link.getAttribute('href')).join(' ');
                if (value) items.push({ id: node.id, label, value, references });
            });
        }
        return items;
    }

    const pages = [...document.querySelectorAll('main.page')];
    const localItems = pages.length ? searchItems(document) : null;
    let siteSearchDocuments = null;
    let siteSearchLoading = null;
    let siteSearchSequence = 0;
    let siteSearchOptions = [];
    let activeSiteSearchOption = -1;
    let siteSearchFailed = false;
    const searchText = value => String(value || '').normalize('NFKC').toLocaleLowerCase().trim();

    function resetSiteSearchSelection() {
        activeSiteSearchOption = -1;
        siteSearchOptions = [];
        siteSearchInput?.removeAttribute('aria-activedescendant');
    }

    function hideSiteSearchResults() {
        siteSearchResults?.classList.remove('is-visible');
        siteSearchResults?.replaceChildren();
        siteSearchResults?.setAttribute('aria-busy', 'false');
        siteSearchInput?.setAttribute('aria-expanded', 'false');
        if (siteSearchStatus) siteSearchStatus.textContent = '';
        resetSiteSearchSelection();
    }

    function closeSiteSearch({ clear = false, restoreFocus = false } = {}) {
        siteSearchSequence += 1;
        siteSearchShell?.classList.remove('is-open');
        siteSearchToggle?.setAttribute('aria-expanded', 'false');
        siteSearchToggle?.setAttribute('aria-label', 'Open search');
        hideSiteSearchResults();
        if (clear && siteSearchInput) siteSearchInput.value = '';
        if (restoreFocus) siteSearchToggle?.focus();
    }

    function showSiteSearchMessage(message, busy = false) {
        if (!siteSearchResults || !siteSearchInput) return;
        resetSiteSearchSelection();
        const item = document.createElement('div');
        item.className = 'blog-search-empty';
        item.setAttribute('role', 'presentation');
        item.textContent = message;
        siteSearchResults.replaceChildren(item);
        siteSearchResults.setAttribute('aria-busy', String(busy));
        siteSearchResults.classList.add('is-visible');
        siteSearchInput.setAttribute('aria-expanded', 'true');
        if (siteSearchStatus) siteSearchStatus.textContent = message;
    }

    async function loadSiteSearchDocuments() {
        if (siteSearchDocuments) return siteSearchDocuments;
        if (siteSearchLoading) return siteSearchLoading;
        // Read the same section text and embedded blog index used by the homepage.
        siteSearchLoading = (async () => {
            const sourceURL = new URL(siteSearchArea.dataset.searchSource, window.location.href);
            if (sourceURL.origin !== window.location.origin) throw new Error('Invalid search source');
            const controller = new AbortController();
            const timeout = window.setTimeout(() => controller.abort(), 12000);
            try {
                let source = document;
                if (!localItems) {
                    const response = await fetch(sourceURL, { signal: controller.signal });
                    if (!response.ok) throw new Error('Search source unavailable');
                    source = new DOMParser().parseFromString(await response.text(), 'text/html');
                }
                const blogData = source.getElementById('blog-search-data');
                if (!source.querySelector('main.searchable') || !blogData) throw new Error('Invalid search source');
                const posts = JSON.parse(blogData.textContent);
                if (!Array.isArray(posts)) throw new Error('Invalid blog search data');
                const documents = (localItems || searchItems(source)).map(({ id, label, value, references }) => ({
                    label,
                    text: value,
                    search: searchText(value + ' ' + references),
                    url: localItems ? '#' + id : new URL('./#' + id, sourceURL).href
                }));
                const basePath = new URL('.', sourceURL).pathname;
                posts.forEach(post => {
                    if (typeof post.title !== 'string' || typeof post.url !== 'string') return;
                    const url = new URL(post.url, sourceURL);
                    if (url.origin !== sourceURL.origin || !url.pathname.startsWith(basePath)) return;
                    const summary = typeof post.summary === 'string' ? post.summary : '';
                    const tags = Array.isArray(post.tags) ? post.tags.join(' ') : '';
                    documents.push({
                        label: 'Blog',
                        text: post.title + (summary ? ' — ' + summary : ''),
                        search: searchText([post.title, summary, tags, post.text].join(' ')),
                        url: url.href
                    });
                });
                siteSearchDocuments = documents;
                return documents;
            } finally {
                window.clearTimeout(timeout);
            }
        })();
        try {
            return await siteSearchLoading;
        } finally {
            // Failed requests can be retried; successful documents remain cached.
            siteSearchLoading = null;
        }
    }

    function renderSiteSearchResults(matches) {
        if (!matches.length) {
            showSiteSearchMessage('No matches');
            return;
        }
        hideSiteSearchResults();
        matches.slice(0, 10).forEach((match, index) => {
            const option = document.createElement('button');
            option.type = 'button';
            option.tabIndex = -1;
            option.id = 'blog-search-option-' + index;
            option.className = 'blog-search-result';
            option.setAttribute('role', 'option');
            option.setAttribute('aria-selected', 'false');
            option.addEventListener('click', () => {
                closeSiteSearch({ clear: true });
                if (match.url === location.hash) showPage(true);
                else window.location.assign(match.url);
            });
            const label = document.createElement('span');
            label.className = 'blog-search-result-label';
            label.textContent = match.label;
            const content = document.createElement('span');
            content.className = 'blog-search-result-text';
            content.textContent = match.text;
            option.append(label, content);
            siteSearchResults.append(option);
            siteSearchOptions.push(option);
        });
        siteSearchResults.classList.add('is-visible');
        siteSearchInput.setAttribute('aria-expanded', 'true');
        if (siteSearchStatus) {
            siteSearchStatus.textContent = matches.length > 10
                ? 'Showing 10 of ' + matches.length + ' matches'
                : matches.length + (matches.length === 1 ? ' match' : ' matches');
        }
    }

    async function runSiteSearch() {
        const sequence = ++siteSearchSequence;
        const query = searchText(siteSearchInput?.value);
        siteSearchFailed = false;
        if (!query) {
            hideSiteSearchResults();
            return;
        }
        if (!siteSearchDocuments) showSiteSearchMessage('Loading search…', true);
        try {
            const documents = await loadSiteSearchDocuments();
            if (sequence !== siteSearchSequence) return;
            const terms = query.split(/\s+/);
            const matches = documents.filter(entry => terms.every(word => entry.search.includes(word)));
            matches.sort((a, b) => Number(b.search.startsWith(query)) - Number(a.search.startsWith(query)));
            renderSiteSearchResults(matches);
        } catch (_) {
            if (sequence !== siteSearchSequence) return;
            siteSearchFailed = true;
            showSiteSearchMessage('Search unavailable. Press Enter or type again to retry.');
        }
    }

    function selectSiteSearchOption(index) {
        if (!siteSearchOptions.length) return;
        activeSiteSearchOption = (index + siteSearchOptions.length) % siteSearchOptions.length;
        siteSearchOptions.forEach((option, current) => {
            const active = current === activeSiteSearchOption;
            option.classList.toggle('is-active', active);
            option.setAttribute('aria-selected', String(active));
        });
        const option = siteSearchOptions[activeSiteSearchOption];
        siteSearchInput.setAttribute('aria-activedescendant', option.id);
        option.scrollIntoView({ block: 'nearest' });
    }

    if (siteSearchArea && siteSearchInput && siteSearchResults) {
        siteSearchToggle?.addEventListener('click', () => {
            if (siteSearchShell.classList.contains('is-open')) {
                closeSiteSearch({ restoreFocus: true });
                return;
            }
            closeMenu();
            siteSearchShell.classList.add('is-open');
            siteSearchToggle.setAttribute('aria-expanded', 'true');
            siteSearchToggle.setAttribute('aria-label', 'Close search');
            if (document.activeElement === siteSearchInput) runSiteSearch();
            else siteSearchInput.focus();
        });
        siteSearchInput.addEventListener('focus', () => {
            closeMenu();
            runSiteSearch();
        });
        siteSearchInput.addEventListener('input', runSiteSearch);
        siteSearchInput.addEventListener('keydown', event => {
            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                closeSiteSearch({ clear: true, restoreFocus: true });
            } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                if (!siteSearchOptions.length) return;
                event.preventDefault();
                const forward = event.key === 'ArrowDown';
                const next = activeSiteSearchOption < 0
                    ? (forward ? 0 : siteSearchOptions.length - 1)
                    : activeSiteSearchOption + (forward ? 1 : -1);
                selectSiteSearchOption(next);
            } else if (event.key === 'Enter') {
                event.preventDefault();
                if (siteSearchFailed) runSiteSearch();
                else siteSearchOptions[Math.max(0, activeSiteSearchOption)]?.click();
            }
        });
        siteSearchInput.closest('form')?.addEventListener('submit', event => event.preventDefault());
        siteSearchArea.addEventListener('focusout', event => {
            if (event.relatedTarget && !siteSearchArea.contains(event.relatedTarget)) closeSiteSearch();
        });
        document.addEventListener('click', event => {
            if (!siteSearchArea.contains(event.target)) closeSiteSearch();
        });
        document.addEventListener('keydown', event => {
            if (event.key === 'Escape' && (siteSearchShell.classList.contains('is-open') || siteSearchResults.classList.contains('is-visible'))) {
                event.preventDefault();
                closeSiteSearch({ clear: true, restoreFocus: true });
            }
        });
        document.addEventListener('keydown', event => {
            if (event.defaultPrevented || event.target.closest('input, textarea, [contenteditable]') || document.querySelector('dialog[open]')) return;
            if (event.key === '/' || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k')) {
                event.preventDefault();
                if (siteSearchShell.classList.contains('is-open')) siteSearchInput.focus();
                else siteSearchToggle.click();
            }
        });
    }

    function showPage(fromNavigation) {
        const hash = location.hash.slice(1);
        if (hash === 'main-content' && fromNavigation) return;
        const target = document.getElementById(hash);
        const page = target?.closest('main.page') || document.getElementById(hash + '-page') || pages[0];
        const [route, label] = sectionLabels[page.id];
        pages.forEach(item => {
            item.hidden = item !== page;
            item.classList.toggle('active', item === page);
        });
        navigation.querySelectorAll('a').forEach(link => {
            if (link.hash === '#' + route) link.setAttribute('aria-current', 'page');
            else link.removeAttribute('aria-current');
        });
        document.title = route === 'home' ? 'Wei Wang | Mathematics' : label + ' | Wei Wang';
        const inside = target && hash !== route && target !== page && page.contains(target);
        if (fromNavigation) {
            document.getElementById('page-announcer').textContent = label;
            const focus = inside ? target : page;
            focus.tabIndex = -1;
            focus.focus({ preventScroll: true });
        }
        if (inside) target.scrollIntoView({ block: 'start' });
        else if (fromNavigation) window.scrollTo({ top: 0, behavior: 'instant' });
    }

    if (pages.length) {
        document.querySelector('.skip-link')?.addEventListener('click', event => {
            event.preventDefault();
            document.getElementById('main-content').focus({ preventScroll: true });
            window.scrollTo({ top: 0, behavior: 'instant' });
        });
        showPage(false);
        window.addEventListener('hashchange', () => showPage(true));
        document.addEventListener('click', event => {
            const link = event.target.closest('a');
            if (link && link.hash && link.href === location.href) {
                event.preventDefault();
                showPage(true);
            }
        });
    }
})();
