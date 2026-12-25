(() => {
    const editor = document.getElementById('editor');
    const preview = document.getElementById('preview');
    const saveButton = document.getElementById('save');
    const confirmButton = document.getElementById('confirm-save-btn');
    const idInput = document.getElementById('articleId');
    const category = document.getElementById('category');
    const tagContainer = document.getElementById('article-tags');
    const status = document.getElementById('editor-status');
    const modal = bootstrap.Modal.getOrCreateInstance(document.getElementById('saveModal'));
    const successToast = bootstrap.Toast.getOrCreateInstance(document.getElementById('save-success-toast'), { delay: 3000 });
    let renderer;
    let timer;
    let loading = true;
    let saving = false;
    let savedText = '';
    let metadata = { categoryId: '', tagIds: [] };
    let snapshots = [];
    let position = -1;
    const toolbar = document.querySelector('.toolbar');
    const workspace = document.querySelector('.markdown-workspace');
    const stateLabel = document.getElementById('document-state');
    const syncToggle = document.getElementById('preview-sync');
    const narrowScreen = matchMedia('(max-width: 767px)');
    let mode = narrowScreen.matches ? 'edit' : 'split';
    let modeChosen = false;
    let sourceMap = [];
    let typingGroup = null;
    let mergeInput = false;
    let composing = false;
    let savedMetadata = { categoryId: '', tagIds: [] };
    let saveFailed = false;
    const workspaceTools = window.createEditorWorkspace({
        editor, workspace,
        readDocument: () => ({ text: editor.value, metadata, dirty: dirty() }),
        restoreDocument: draft => {
            remember();
            editor.value = draft.text;
            metadata = { categoryId: draft.metadata.categoryId || '', tagIds: [...draft.metadata.tagIds] };
            remember(); render();
        }
    });

    function metadataKey(value) {
        return JSON.stringify([String(value.categoryId || ''), value.tagIds.map(String).sort()]);
    }
    function dirty() { return editor.value !== savedText || metadataKey(metadata) !== metadataKey(savedMetadata); }
    function updateState() {
        stateLabel.textContent = loading ? '正在加载…' : saving ? '正在保存…' : saveFailed ? '保存失败，请重试' : dirty() ? '有未保存修改' : Number(idInput.value) > 0 ? '已保存' : '尚未保存';
        stateLabel.classList.toggle('text-warning', !loading && !saving && dirty());
        workspaceTools.changed();
    }
    function setMode(next) {
        mode = next;
        workspace.dataset.mode = mode;
        document.getElementById('source-pane').hidden = mode === 'preview';
        document.getElementById('preview-pane').hidden = mode === 'edit';
        syncToggle.disabled = mode !== 'split';
        document.querySelectorAll('[data-editor-mode]').forEach(button => {
            const active = button.dataset.editorMode === mode;
            button.classList.toggle('active', active);
            button.setAttribute('aria-pressed', String(active));
        });
        if (renderer) render();
    }
    document.querySelectorAll('[data-editor-mode]').forEach(button => button.addEventListener('click', () => {
        modeChosen = true; setMode(button.dataset.editorMode);
    }));
    narrowScreen.addEventListener('change', () => { if (!modeChosen) setMode(narrowScreen.matches ? 'edit' : 'split'); });
    setMode(mode);

    function message(text, error = false) {
        status.textContent = text;
        document.getElementById('save-status').textContent = error ? text : '';
        status.classList.toggle('text-danger', error);
    }
    function render() {
        clearTimeout(timer);
        timer = null;
        const scrollTop = preview.scrollTop;
        const top = preview.getBoundingClientRect().top;
        const anchor = [...preview.children].find(node => node.getBoundingClientRect().bottom > top);
        const offset = anchor ? anchor.getBoundingClientRect().top - top : 0;
        renderer.render(editor.value, preview);
        preview.scrollTop = anchor?.isConnected ? preview.scrollTop + anchor.getBoundingClientRect().top - top - offset : scrollTop;
        sourceMap = [...preview.querySelectorAll('[data-line]')].map(element => ({ element, start: Number(element.dataset.line), end: Number(element.dataset.lineEnd) }));
        updateState();
        if (document.activeElement === editor) syncCursor();
    }
    function snapshot() {
        return { text: editor.value, start: editor.selectionStart, end: editor.selectionEnd };
    }
    function remember() {
        typingGroup = null;
        if (snapshots[position]?.text === editor.value) {
            snapshots[position] = snapshot();
            return;
        }
        snapshots = snapshots.slice(0, position + 1);
        snapshots.push(snapshot());
        if (snapshots.length > 100) snapshots.shift();
        position = snapshots.length - 1;
    }
    function restore(step) {
        typingGroup = null;
        const next = position + step;
        if (next < 0 || next >= snapshots.length) return;
        position = next;
        const state = snapshots[position];
        editor.value = state.text;
        editor.focus();
        editor.setSelectionRange(state.start, state.end);
        render();
    }
    function replace(start, end, text, selectionStart, selectionEnd = selectionStart) {
        remember();
        editor.setRangeText(text, start, end, 'end');
        editor.focus();
        editor.setSelectionRange(selectionStart, selectionEnd);
        remember();
        render();
    }
    function wrap(before, after) {
        const start = editor.selectionStart, end = editor.selectionEnd;
        replace(start, end, before + editor.value.slice(start, end) + after, start + before.length, end + before.length);
    }
    function insert(text) {
        const start = editor.selectionStart;
        replace(start, editor.selectionEnd, text, start + text.length);
    }
    function prefixLines(prefix, heading = false) {
        const start = editor.value.lastIndexOf('\n', editor.selectionStart - 1) + 1;
        const end = editor.selectionEnd;
        const text = editor.value.slice(start, end).split('\n').map(line =>
            prefix + (heading ? line.replace(/^ {0,3}#{1,6}[ \t]+/, '') : line)).join('\n');
        replace(start, end, text, start + text.length);
    }
    function insertBlock(text, selectOffset = 0, selectLength = text.length) {
        const start = editor.selectionStart, end = editor.selectionEnd;
        const before = start > 0 ? '\n\n' : '';
        replace(start, end, before + text + '\n\n', start + before.length + selectOffset, start + before.length + selectOffset + selectLength);
    }
    const imageElement = document.getElementById('imageModal');
    const imageModal = bootstrap.Modal.getOrCreateInstance(imageElement);
    const imageFile = document.getElementById('image-file');
    const imageUrl = document.getElementById('image-url');
    const imageSubmit = document.getElementById('image-submit');
    let imageSelection;
    imageElement.addEventListener('shown.bs.modal', () => imageUrl.focus());
    imageElement.addEventListener('hidden.bs.modal', () => { imageSelection = null; });
    // A chosen file takes precedence over the address field.
    imageFile.addEventListener('change', () => { imageUrl.disabled = imageFile.files.length > 0; });
    function linkedImage() {
        let url;
        try {
            url = new URL(imageUrl.value.trim());
            if (!['https:', 'http:'].includes(url.protocol)) throw new Error();
        } catch (_) { throw new Error('请输入有效的 HTTP 或 HTTPS 图片地址。'); }
        return url.href.replace(/[()<>]/g, char => '%' + char.charCodeAt(0).toString(16));
    }
    async function uploadedImage(file) {
        const result = await upload(file);
        if (!result.image) throw new Error('浏览器无法显示这种格式的图片，请转换为 PNG、JPG 等格式。');
        return result.url;
    }
    document.getElementById('image-form').addEventListener('submit', async event => {
        event.preventDefault();
        const selection = imageSelection;
        if (!selection || imageSubmit.disabled) return;
        const error = document.getElementById('image-error');
        const file = imageFile.files[0];
        let source;
        error.textContent = '';
        imageSubmit.disabled = true;
        if (file) imageSubmit.textContent = '正在上传…';
        try { source = file ? await uploadedImage(file) : linkedImage(); }
        catch (reason) { if (imageSelection === selection) error.textContent = reason.message; return; }
        finally { imageSubmit.disabled = false; imageSubmit.textContent = '插入'; }
        if (imageSelection !== selection) return; // The dialog was closed during the upload.
        const alt = document.getElementById('image-alt').value.replace(/[\\[\]]/g, '\\$&');
        editor.setSelectionRange(selection.start, selection.end);
        const markdown = '![' + alt + '](' + source + ')';
        insertBlock(markdown, markdown.length, 0);
        imageModal.hide();
        imageSelection = null;
    });
    const filePicker = document.getElementById('file-picker');
    const maxUploadBytes = Number(workspace.dataset.maxUploadBytes);
    let uploads = 0;
    async function upload(file) {
        if (!file.size) throw new Error('文件是空的');
        if (file.size > maxUploadBytes) throw new Error('超过 ' + Math.floor(maxUploadBytes / 1048576) + ' MB 的大小上限');
        const body = new FormData();
        body.append('file', file);
        uploads++;
        try {
            return await requestJson('/api/files', { method: 'POST', headers: { 'X-Requested-With': 'fetch' }, body });
        } finally { uploads--; }
    }
    // Picked, pasted and dropped files: images are embedded, anything else becomes a download link.
    async function insertFiles(files) {
        if (loading || !renderer || !files.length) return;
        const links = [], failures = [];
        for (const [index, file] of files.entries()) {
            message('正在上传 ' + file.name + (files.length > 1 ? '（' + (index + 1) + '/' + files.length + '）' : '') + '…');
            try {
                const result = await upload(file);
                links.push((result.image ? '!' : '') + '[' + file.name.replace(/[\\`*_[\]<>~^=+$]/g, '\\$&') + '](' + result.url + ')');
            } catch (error) { failures.push(file.name + '：' + error.message); }
        }
        // Changing the text during IME composition would break the user's input.
        if (composing) await new Promise(resolve => editor.addEventListener('compositionend', resolve, { once: true }));
        if (links.length) {
            // The user may have kept typing; insert at the current cursor without replacing a selection.
            editor.setSelectionRange(editor.selectionEnd, editor.selectionEnd);
            const markdown = links.join('\n\n');
            insertBlock(markdown, markdown.length, 0);
        }
        message(failures.length ? '上传失败：' + failures.join('；') : '', failures.length > 0);
    }
    filePicker.addEventListener('change', () => {
        const files = [...filePicker.files];
        filePicker.value = ''; // Allow picking the same file again.
        insertFiles(files);
    });
    editor.addEventListener('paste', event => {
        const { files, types } = event.clipboardData;
        // Office apps put a picture next to the copied text; keep the text in that case.
        if (!files.length || (types.includes('text/plain') && types.includes('text/html'))) return;
        event.preventDefault();
        insertFiles([...files]);
    });
    // Cover the whole workspace, otherwise a file dropped beside the editor replaces the page.
    ['dragover', 'drop'].forEach(type => workspace.addEventListener(type, event => {
        if (!event.dataTransfer.types.includes('Files') || event.target.closest('.modal')) return;
        event.preventDefault();
        if (type === 'drop') insertFiles([...event.dataTransfer.files]);
    }));
    function action(name, button) {
        if (loading || !renderer) return;
        const wrappers = { bold: ['**','**'], italic: ['*','*'], strike: ['~~','~~'], 'inline-code': ['`','`'], link: ['[','](https://)'] };
        if (wrappers[name]) return wrap(...wrappers[name]);
        if (/^h[1-6]$/.test(name)) return prefixLines('#'.repeat(Number(name[1])) + ' ', true);
        if (name === 'quote') return prefixLines('> ');
        if (name === 'ul') return prefixLines('- ');
        if (name === 'ol') return prefixLines('1. ');
        if (name === 'hr') return insertBlock('---', 3, 0);
        if (name === 'table') return insertBlock('| 列名 1 | 列名 2 |\n| --- | --- |\n| 内容 | 内容 |', 2, 4);
        if (name === 'code') {
            const selection = editor.value.slice(editor.selectionStart, editor.selectionEnd);
            const runs = selection.match(/`+/g) || [];
            const fence = '`'.repeat(Math.max(3, ...runs.map(run => run.length + 1)));
            const prefix = fence + (button?.dataset.language || '') + '\n';
            return insertBlock(prefix + selection + '\n' + fence, prefix.length, selection.length);
        }
        if (name === 'emoji') return insert(button.dataset.emoji);
        if (name === 'image') {
            imageSelection = { start: editor.selectionStart, end: editor.selectionEnd };
            document.getElementById('image-form').reset();
            imageUrl.disabled = false;
            document.getElementById('image-alt').value = editor.value.slice(imageSelection.start, imageSelection.end);
            document.getElementById('image-error').textContent = '';
            imageModal.show();
            return;
        }
        if (name === 'file') return filePicker.click();
        if (name === 'task') return prefixLines('- [ ] ');
        if (name === 'undo') return restore(-1);
        if (name === 'redo') return restore(1);
        if (name === 'fullscreen') {
            const request = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
            request.catch(() => message('当前浏览器无法切换全屏', true));
            return;
        }
        insert(name);
    }
    // Preserve the textarea selection, but execute on click for keyboard/touch access.
    toolbar.addEventListener('mousedown', event => {
        if (event.target.closest('[data-action]')) event.preventDefault();
    });
    toolbar.addEventListener('click', event => {
        const button = event.target.closest('[data-action]');
        if (button) { event.preventDefault(); action(button.dataset.action, button); }
    });
    editor.addEventListener('beforeinput', event => {
        if (loading || composing) return;
        const previous = snapshots[position];
        mergeInput = typingGroup && Date.now() - typingGroup.time < 800 &&
            event.inputType === typingGroup.type &&
            ['insertText', 'deleteContentBackward', 'deleteContentForward'].includes(event.inputType) &&
            previous?.start === editor.selectionStart && previous?.end === editor.selectionEnd;
        if (!mergeInput) remember();
    });
    editor.addEventListener('input', event => {
        clearTimeout(timer);
        updateState();
        if (composing || event.isComposing) return;
        if (mergeInput && position > 0) snapshots[position] = snapshot();
        else remember();
        typingGroup = { time: Date.now(), type: event.inputType };
        mergeInput = false;
        timer = setTimeout(render, 180);
    });
    editor.addEventListener('compositionstart', () => { clearTimeout(timer); timer = null; remember(); composing = true; });
    editor.addEventListener('compositionend', () => { composing = false; remember(); render(); });
    editor.addEventListener('blur', () => { typingGroup = null; });
    editor.addEventListener('keydown', event => {
        if (event.isComposing || loading) return;
        if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','PageUp','PageDown'].includes(event.key)) typingGroup = null;
        if ((event.ctrlKey || event.metaKey) && ['z','y','s','b','i','k'].includes(event.key.toLowerCase())) {
            event.preventDefault();
            const format = { b: 'bold', i: 'italic', k: 'link' }[event.key.toLowerCase()];
            if (format) action(format);
            else if (event.key.toLowerCase() === 's') saveButton.click();
            else restore(event.key.toLowerCase() === 'y' || event.shiftKey ? 1 : -1);
        } else if (event.key === 'Tab') {
            event.preventDefault(); insert('    ');
        }
    });
    function syncCursor() {
        if (!syncToggle.checked || mode !== 'split' || composing) return;
        // A pending render has stale line numbers; synchronize only after flushing it.
        if (timer) render();
        const line = editor.value.slice(0, editor.selectionStart).split('\n').length - 1;
        let match;
        for (const item of sourceMap) {
            if (item.start <= line && line < item.end && (!match || item.end - item.start <= match.end - match.start)) match = item;
        }
        if (!match) return;
        const box = preview.getBoundingClientRect(), item = match.element.getBoundingClientRect();
        if (item.height > preview.clientHeight) {
            const ratio = (line - match.start) / Math.max(1, match.end - match.start - 1);
            preview.scrollTop += item.top - box.top + ratio * item.height - preview.clientHeight / 2;
        } else if (item.top < box.top || item.bottom > box.bottom) preview.scrollTop += item.top - box.top - 20;
    }
    editor.addEventListener('keyup', event => {
        if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','PageUp','PageDown'].includes(event.key)) syncCursor();
    });
    editor.addEventListener('click', () => { typingGroup = null; syncCursor(); });
    syncToggle.addEventListener('change', syncCursor);

    async function requestJson(url, options) {
        const response = await fetch(url, options);
        if (response.redirected || response.status === 401 || response.status === 403) {
            throw new Error('登录已失效，请在新标签页重新登录后再保存；当前内容仍保留。');
        }
        if (!response.ok) throw new Error('请求失败（' + response.status + '），请稍后重试。');
        if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('服务器未返回有效数据，请检查登录状态。');
        return response.json();
    }
    function selectedMetadata() {
        return { categoryId: category.value, tagIds: [...tagContainer.querySelectorAll('input:checked')].map(input => Number(input.value)) };
    }
    document.getElementById('saveModal').addEventListener('hide.bs.modal', () => { metadata = selectedMetadata(); updateState(); });
    document.getElementById('saveModal').addEventListener('change', () => { metadata = selectedMetadata(); updateState(); });
    saveButton.addEventListener('click', async () => {
        if (loading || saving) return;
        saveButton.disabled = true;
        try {
            render();
            const [categories, tags] = await Promise.all([requestJson('/api/categories?page=1&size=100'), requestJson('/api/tags?page=1&size=100')]);
            category.replaceChildren(new Option('请选择一个分类...', ''));
            categories.list.forEach(item => category.add(new Option(item.NAME, item.ID)));
            category.value = String(metadata.categoryId || '');
            tagContainer.replaceChildren();
            tags.list.forEach(item => {
                const input = document.createElement('input');
                input.type = 'checkbox'; input.className = 'btn-check tag-input'; input.id = 'tag-' + item.ID; input.value = item.ID;
                input.checked = metadata.tagIds.map(String).includes(String(item.ID));
                const label = document.createElement('label');
                label.className = 'btn btn-outline-secondary btn-sm rounded-pill'; label.htmlFor = input.id; label.textContent = item.NAME;
                tagContainer.append(input, label);
            });
            message(''); modal.show();
        } catch (error) { message(error.message, true); }
        finally { saveButton.disabled = false; }
    });
    confirmButton.addEventListener('click', async () => {
        if (saving || loading) return;
        if (!category.value) return message('请选择一个分类', true);
        if (!editor.value.trim()) return message('请先填写文章内容', true);
        saveFailed = false;
        saving = true; updateState(); confirmButton.disabled = saveButton.disabled = true;
        try {
            render(); // Flush pending preview before collecting the save payload.
            const contentMd = editor.value;
            const selected = selectedMetadata();
            const id = await requestJson('/api/articles/save', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: Number(idInput.value) || 0, contentMd, contentHtml: preview.innerHTML, categoryId: Number(selected.categoryId), tagIds: selected.tagIds })
            });
            if (!Number.isSafeInteger(id) || id <= 0) throw new Error('服务器未返回有效文章 ID，请核对保存结果。');
            idInput.value = id;
            const url = new URL(location.href); url.searchParams.set('id', id); history.replaceState(null, '', url);
            savedText = contentMd; savedMetadata = selected;
            metadata = selectedMetadata();
            modal.hide();
            message('');
            workspaceTools.saved(id);
            successToast.show();
        } catch (error) { saveFailed = true; message(error.message, true); }
        finally { saving = false; confirmButton.disabled = saveButton.disabled = false; updateState(); }
    });
    window.addEventListener('beforeunload', event => {
        if (dirty() || uploads) { event.preventDefault(); event.returnValue = ''; }
    });
    async function initialize() {
        editor.disabled = saveButton.disabled = true;
        try {
            renderer = window.createBlogMarkdown();
            const id = new URLSearchParams(location.search).get('id');
            if (id) {
                message('正在加载文章…');
                const article = await requestJson('/api/articles/' + encodeURIComponent(id));
                if (typeof article.CONTENT_MD !== 'string') throw new Error('文章正文格式异常，无法编辑。');
                editor.value = article.CONTENT_MD; idInput.value = article.ID;
                metadata = { categoryId: article.CATEGORY_ID, tagIds: article.tagIds || [] };
            }
            render(); savedText = editor.value; savedMetadata = { ...metadata, tagIds: [...metadata.tagIds] }; remember(); loading = false; updateState();
            editor.disabled = saveButton.disabled = false; message('');
            workspaceTools.offerDraft();
        } catch (error) { message(error.message, true); }
    }
    initialize();
})();
