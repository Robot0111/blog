document.addEventListener('DOMContentLoaded', () => {
    const html = document.documentElement;
    const toggle = document.getElementById('themeToggle');
    const icon = document.getElementById('themeIcon');
    function syncTheme() {
        const dark = html.dataset.bsTheme === 'dark';
        html.style.colorScheme = dark ? 'dark' : 'light';
        if (icon) icon.className = dark ? 'bi bi-sun' : 'bi bi-moon';
        if (toggle) {
            toggle.setAttribute('aria-label', dark ? '切换浅色主题' : '切换深色主题');
            toggle.title = dark ? '切换浅色主题' : '切换深色主题';
        }
        const link = document.getElementById('change-codeTheme');
        if (link) link.href = link.href.replace(/github(?:-dark)?\.min\.css/, dark ? 'github-dark.min.css' : 'github.min.css');
    }
    syncTheme();
    toggle?.addEventListener('click', () => {
        html.dataset.bsTheme = html.dataset.bsTheme === 'dark' ? 'light' : 'dark';
        try { localStorage.setItem('theme', html.dataset.bsTheme); } catch (_) {}
        syncTheme();
    });
    document.getElementById('backToTop')?.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    });
    function updateLayout() {
        const nav = document.getElementById('nav');
        if (!nav) return;
        const footer = document.getElementById('site-footer');
        html.style.setProperty('--nav-height', (nav.offsetHeight + (footer?.offsetHeight || 0)) + 'px');
    }
    updateLayout();
    window.addEventListener('load', updateLayout);
    window.addEventListener('resize', updateLayout);
});
