// Layout, writing statistics, and recoverable local drafts are independent of saving.
window.createEditorWorkspace = function ({ editor, workspace, readDocument, restoreDocument }) {
    const draftLabel = document.getElementById('draft-state');
    const notice = document.getElementById('draft-notice');
    const description = document.getElementById('draft-description');
    const account = document.getElementById('editor-user').textContent.trim() || 'default';
    const prefix = 'keep-blog:draft:' + encodeURIComponent(account) + ':';
    let draftKey = prefix + (new URLSearchParams(location.search).get('id') || 'new');
    let pendingDraft = null;
    let ready = false;
    let timer;
    let lastStored = null;
    let countedText;
    function metrics() {
        const text = editor.value;
        if (text !== countedText) {
            document.getElementById('editor-count').textContent = Array.from(text.replace(/\s/g, '')).length + ' 字符（不含空白）';
            countedText = text;
        }
        const before = text.slice(0, editor.selectionStart);
        const line = before.split('\n').length;
        const column = Array.from(before.slice(before.lastIndexOf('\n') + 1)).length + 1;
        document.getElementById('editor-position').textContent = `第 ${line} 行，第 ${column} 列`;
    }
    function persist() {
        clearTimeout(timer);
        if (!ready || pendingDraft) return;
        const current = readDocument();
        try {
            if (!current.dirty) {
                localStorage.removeItem(draftKey); lastStored = null;
                draftLabel.textContent = '';
                return;
            }
            const value = JSON.stringify({ text: current.text, metadata: current.metadata });
            if (value === lastStored) return;
            localStorage.setItem(draftKey, JSON.stringify({ version: 1, ...JSON.parse(value), savedAt: Date.now() }));
            lastStored = value;
            draftLabel.textContent = '草稿已保存在本机';
        } catch (_) { draftLabel.textContent = '本机草稿保存失败，请及时保存文章'; }
    }
    function changed() {
        metrics();
        clearTimeout(timer);
        if (ready && !pendingDraft) timer = setTimeout(persist, 600);
    }
    function offerDraft() {
        ready = true;
        try {
            const raw = localStorage.getItem(draftKey);
            if (!raw) return;
            const draft = JSON.parse(raw);
            if (draft.version !== 1 || typeof draft.text !== 'string' || !Array.isArray(draft.metadata?.tagIds)) return;
            const current = readDocument();
            if (draft.text === current.text && JSON.stringify(draft.metadata) === JSON.stringify(current.metadata)) {
                localStorage.removeItem(draftKey); return;
            }
            pendingDraft = draft;
            description.textContent = '发现本机未保存草稿（' + new Date(draft.savedAt).toLocaleString() + '），是否恢复？';
            notice.hidden = false;
            draftLabel.textContent = '有草稿待恢复';
        } catch (_) { draftLabel.textContent = '无法读取本机草稿'; }
    }
    document.getElementById('restore-draft').addEventListener('click', () => {
        if (!pendingDraft) return;
        const draft = pendingDraft;
        pendingDraft = null; notice.hidden = true;
        restoreDocument(draft);
        changed();
    });
    document.getElementById('discard-draft').addEventListener('click', () => {
        try { localStorage.removeItem(draftKey); } catch (_) {}
        pendingDraft = null; notice.hidden = true; lastStored = null;
        draftLabel.textContent = '';
        changed();
    });
    // Do not silently overwrite a recovery choice with new edits or a server save.
    function saved(id) {
        if (!pendingDraft) {
            try { localStorage.removeItem(draftKey); } catch (_) {}
            draftKey = prefix + id;
            lastStored = null;
            persist();
        }
    }
    window.addEventListener('pagehide', persist);
    window.addEventListener('beforeunload', persist);
    document.addEventListener('visibilitychange', () => { if (document.hidden) persist(); });
    editor.addEventListener('keyup', metrics);
    editor.addEventListener('click', metrics);
    editor.addEventListener('select', metrics);

    const divider = document.getElementById('editor-divider');
    const panes = document.querySelector('.editor-panes');
    let width = 50;
    function resize(value) {
        width = Math.max(25, Math.min(75, value));
        workspace.style.setProperty('--editor-width', width + 'fr');
        workspace.style.setProperty('--preview-width', (100 - width) + 'fr');
        divider.setAttribute('aria-valuenow', String(Math.round(width)));
    }
    divider.addEventListener('pointerdown', event => {
        if (event.button !== 0) return;
        event.preventDefault(); divider.setPointerCapture(event.pointerId);
    });
    divider.addEventListener('pointermove', event => {
        if (!divider.hasPointerCapture(event.pointerId)) return;
        const rect = panes.getBoundingClientRect();
        resize((event.clientX - rect.left) / rect.width * 100);
    });
    divider.addEventListener('pointerup', event => {
        if (divider.hasPointerCapture(event.pointerId)) divider.releasePointerCapture(event.pointerId);
    });
    divider.addEventListener('dblclick', () => resize(50));
    divider.addEventListener('keydown', event => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        resize(event.key === 'Home' ? 25 : event.key === 'End' ? 75 : width + (event.key === 'ArrowRight' ? 2 : -2));
    });
    metrics();
    return { changed, offerDraft, saved, persist };
};
