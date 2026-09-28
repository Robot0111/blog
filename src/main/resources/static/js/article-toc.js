// Called after Markdown and math have produced the final article headings.
window.buildArticleToc = function (container) {
    const panel = document.getElementById('article-toc');
    const list = document.getElementById('article-toc-list');
    const empty = document.getElementById('article-toc-empty');
    if (!panel || !list) return;
    const headings = [...container.querySelectorAll('h1, h2, h3, h4, h5, h6')];
    list.replaceChildren();
    empty.hidden = headings.length > 0;
    empty.textContent = '本文暂无章节标题';
    const mobile = matchMedia('(max-width: 767px)');
    if (!headings.length) return;

    const baseLevel = Math.min(...headings.map(h => Number(h.tagName[1])));
    const links = headings.map((heading, index) => {
        // Preserve existing unique anchors; repeated titles still receive unique IDs.
        if (!heading.id || document.getElementById(heading.id) !== heading) {
            let id = `article-section-${index + 1}`;
            while (document.getElementById(id)) id += '-section';
            heading.id = id;
        }
        heading.tabIndex = -1;
        const item = document.createElement('li');
        item.style.setProperty('--toc-depth', Number(heading.tagName[1]) - baseLevel);
        const link = document.createElement('a');
        link.href = `#${encodeURIComponent(heading.id)}`;
        link.textContent = heading.textContent.trim() || '未命名章节';
        item.append(link);
        list.append(item);
        link.addEventListener('click', event => {
            if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            history.pushState(null, '', link.hash);
            heading.focus({ preventScroll: true });
            heading.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
            activate(index);
        });
        return link;
    });
    let active = -1;
    function activate(index) {
        if (index === active) return;
        if (active >= 0) links[active].removeAttribute('aria-current');
        links[index].setAttribute('aria-current', 'location');
        active = index;
        // Scroll only the directory, never the article, to keep long TOCs usable.
        if (!mobile.matches) {
            const nav = list.parentElement;
            const linkRect = links[index].getBoundingClientRect();
            const navRect = nav.getBoundingClientRect();
            if (linkRect.top < navRect.top || linkRect.bottom > navRect.bottom) {
                nav.scrollTop += linkRect.top - navRect.top - nav.clientHeight / 2;
            }
        }
    }
    let scheduled = false;
    function update() {
        scheduled = false;
        let index = 0;
        for (let i = 0; i < headings.length; i++) {
            if (headings[i].getBoundingClientRect().top <= 100) index = i;
            else break;
        }
        activate(index);
    }
    function scheduleUpdate() {
        if (!scheduled) { scheduled = true; requestAnimationFrame(update); }
    }
    function followHash() {
        let id;
        try { id = decodeURIComponent(location.hash.slice(1)); } catch (_) { return; }
        const index = headings.findIndex(h => h.id === id);
        if (index >= 0) {
            headings[index].scrollIntoView({ block: 'start', behavior: 'instant' });
            activate(index);
        }
    }
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate);
    window.addEventListener('hashchange', followHash);
    // Account for image loading and browser scroll restoration.
    window.addEventListener('load', () => { followHash(); scheduleUpdate(); });
    container.addEventListener('load', scheduleUpdate, true);
    followHash();
    update();
};
