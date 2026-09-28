// Shared by the editor and the public article page.
window.createBlogMarkdown = function () {
    const highlightCache = new Map();
    let cacheSize = 0;
    const renderedText = new WeakMap();
    const sourceHtml = new WeakMap();
    const md = window.markdownit({
        html: true, linkify: true, typographer: true,
        highlight(code, language) {
            const key = JSON.stringify([language || '', code]);
            if (highlightCache.has(key)) {
                const cached = highlightCache.get(key);
                highlightCache.delete(key); highlightCache.set(key, cached);
                return cached;
            }
            let body;
            if (language && window.hljs?.getLanguage(language)) {
                try { body = window.hljs.highlight(code, { language, ignoreIllegals: true }).value; } catch (_) {}
            }
            const html = '<pre><code class="hljs">' + (body ?? md.utils.escapeHtml(code)) + '</code></pre>';
            const size = key.length + html.length;
            if (size < 500000) {
                while (highlightCache.size >= 64 || cacheSize + size > 500000) {
                    const oldest = highlightCache.keys().next().value;
                    cacheSize -= oldest.length + highlightCache.get(oldest).length;
                    highlightCache.delete(oldest);
                }
                highlightCache.set(key, html); cacheSize += size;
            }
            return html;
        }
    });
    ['Emoji', 'Sub', 'Sup', 'Footnote', 'Deflist', 'Abbr', 'Ins', 'Mark'].forEach(name => {
        const plugin = window['markdownit' + name];
        if (typeof plugin !== 'function') throw new Error('Markdown 插件加载失败：' + name);
        md.use(plugin);
    });
    // Transform only task markers at the beginning of list paragraphs, never code.
    md.core.ruler.after('inline', 'task_checkboxes', state => {
        state.tokens.forEach((token, index, tokens) => {
            if (token.type !== 'inline' || tokens[index - 1]?.type !== 'paragraph_open' || tokens[index - 2]?.type !== 'list_item_open') return;
            const first = token.children?.[0];
            if (first?.type !== 'text') return;
            const match = /^\[([ xX])\](?:[ \t]+|$)/.exec(first.content);
            if (!match) return;
            first.content = first.content.slice(match[0].length);
            const checkbox = new state.Token('html_inline', '', 0);
            checkbox.content = '<input type="checkbox" disabled aria-label="任务状态"' + (match[1].toLowerCase() === 'x' ? ' checked' : '') + '> ';
            token.children.unshift(checkbox);
            tokens[index - 2].attrJoin('class', 'markdown-task');
        });
    });
    md.core.ruler.push('source_lines', state => {
        state.tokens.forEach(token => {
            if (token.map && token.type.endsWith('_open')) {
                token.attrSet('data-line', token.map[0]);
                token.attrSet('data-line-end', token.map[1]);
            }
        });
    });
    // Fenced/indented code has no opening token, so attach its source map here.
    ['fence', 'code_block'].forEach(type => {
        const original = md.renderer.rules[type];
        md.renderer.rules[type] = (tokens, index, options, env, self) => {
            const html = original(tokens, index, options, env, self);
            const map = tokens[index].map;
            return map ? html.replace('<pre', `<pre data-line="${map[0]}" data-line-end="${map[1]}"`) : html;
        };
    });
    return {
        render(text, target) {
            text = text || '';
            if (renderedText.get(target) === text) return false;
            const template = document.createElement('template');
            template.innerHTML = md.render(text);
            const available = new Map();
            for (const node of target.childNodes) {
                const signature = sourceHtml.get(node);
                if (signature === undefined) continue;
                if (!available.has(signature)) available.set(signature, []);
                available.get(signature).push(node);
            }
            const nodes = [...template.content.childNodes].map(node => {
                // Ignore source line offsets when matching unchanged blocks after insertions.
                const signature = (node.outerHTML ?? node.textContent).replace(/ data-line(?:-end)?="\d+"/g, '');
                const previous = available.get(signature)?.shift();
                if (previous) {
                    const mapped = element => element.nodeType === 1 ? [element, ...element.querySelectorAll('[data-line]')].filter(el => el.hasAttribute('data-line')) : [];
                    const oldLines = mapped(previous), newLines = mapped(node);
                    newLines.forEach((el, index) => {
                        if (oldLines[index]) {
                            oldLines[index].dataset.line = el.dataset.line;
                            oldLines[index].dataset.lineEnd = el.dataset.lineEnd;
                        }
                    });
                    return previous;
                }
                sourceHtml.set(node, signature);
                if (node.nodeType === 1 && !['PRE', 'CODE', 'SCRIPT', 'STYLE', 'TEXTAREA', 'NOSCRIPT'].includes(node.tagName) && typeof window.renderMathInElement === 'function') {
                    window.renderMathInElement(node, {
                        delimiters: [
                            { left: '$$', right: '$$', display: true },
                            { left: '\\[', right: '\\]', display: true },
                            { left: '$', right: '$', display: false },
                            { left: '\\(', right: '\\)', display: false }
                        ], throwOnError: false
                    });
                }
                return node;
            });
            // Leave unchanged nodes in place rather than replacing the entire preview.
            let cursor = target.firstChild;
            for (const node of nodes) {
                if (node === cursor) cursor = cursor.nextSibling;
                else target.insertBefore(node, cursor);
            }
            while (cursor) { const next = cursor.nextSibling; cursor.remove(); cursor = next; }
            renderedText.set(target, text);
            return true;
        }
    };
};
