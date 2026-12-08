(() => {
    'use strict';

    const goEndpoint = 'https://play.golang.org/compile';
    const rustEndpoint = 'https://play.rust-lang.org/execute';
    const defaultTimeout = 15000;
    const archiveMarker = /^-- (.+) --$/;
    const goTestName = /^Test[A-Za-z0-9_]+$/;
    const rustTestName = /^(?:[A-Za-z_][A-Za-z0-9_]*::)*[A-Za-z_][A-Za-z0-9_]*$/;

    function goFiles(text) {
        const files = new Map();
        for (const [index, line] of text.split('\n').entries()) {
            const marker = archiveMarker.exec(line);
            if (!marker) {
                if (index === 0) throw new Error('Начните архив со строки -- main.go -- или другого файла упражнения.');
                continue;
            }

            const name = marker[1];
            if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name) ||
                /^(prog\.go|go\.(mod|sum)|go\.work(\.sum)?)$|_test\.go$/i.test(name) ||
                files.has(name.toLowerCase())) {
                throw new Error('Проверьте имена файлов. Зарезервированные, тестовые и повторные имена недопустимы.');
            }
            files.set(name.toLowerCase(), name);
        }
        // Keep the names case-sensitive when comparing with the original exercise.
        return new Set(files.values());
    }

    function requestSource(source, format, filenames, pinned, checking) {
        if (format === 'txtar') {
            const edited = goFiles(source);
            if (edited.size !== filenames.size || [...edited].some(name => !filenames.has(name))) {
                throw new Error('Сохраните имена всех файлов упражнения.');
            }
        } else if (source.split('\n').some(line => archiveMarker.test(line))) {
            throw new Error('Упражнение принимает один файл Go без разделителей txtar.');
        }
        if (!checking) return source;

        const boundary = source.endsWith('\n') ? '' : '\n';
        const code = format === 'txtar' ? source : '-- main.go --\n' + source;
        return code + boundary + '-- prog.go --\n' + pinned;
    }

    function result(status, output = '', diagnostics = '', events = []) {
        return { status, output, diagnostics, events };
    }

    function countExpected(output, pattern, expected) {
        const found = [...output.matchAll(pattern)].map(event => event[1]);
        const unique = new Set(found);
        return found.length === expected.length && expected.every(name => unique.has(name));
    }

    function parseGo(data, expected) {
        if (!data || typeof data.Errors !== 'string' || typeof data.IsTest !== 'boolean' ||
            !Number.isInteger(data.Status) || !Number.isInteger(data.TestsFailed) || data.TestsFailed < 0 ||
            !(data.Events === null || Array.isArray(data.Events))) {
            return result('Сервис вернул неполный или некорректный ответ.');
        }

        let output = '';
        const events = data.Events || [];
        for (const event of events) {
            if (!event || typeof event.Message !== 'string' || !['stdout', 'stderr'].includes(event.Kind) ||
                !Number.isInteger(event.Delay) || event.Delay < 0) {
                return result('Сервис вернул неполный или некорректный ответ.');
            }
            if (event.Kind === 'stdout') output += event.Message;
        }

        const display = message => result(message, output, data.Errors, events);
        if (/timeout running (go build|program)/i.test(data.Errors)) {
            return display('Go Playground остановил выполнение по таймауту.');
        }
        if (data.Errors) return display('Go Playground сообщил об ошибке.');

        const checking = expected.length > 0;
        if (data.IsTest !== checking) {
            return display(checking ? 'Сервис не подтвердил запуск тестов.' : 'Сервис запустил тесты вместо программы.');
        }
        if (data.Status !== 0 || data.TestsFailed > 0) {
            return display(checking ? 'Проверка завершилась с ошибкой.' : 'Программа завершилась с ошибкой.');
        }
        if (checking) {
            const ran = countExpected(output, /^=== RUN[ \t]+(Test[A-Za-z0-9_]+)[ \t]*$/gm, expected);
            const passed = countExpected(output, /^--- PASS: (Test[A-Za-z0-9_]+) \([^\r\n]*\)[ \t]*$/gm, expected);
            if (!ran || !passed) return display('Сервис не подтвердил прохождение всех ожидаемых тестов.');
            return display('Проверка пройдена. Тестов: ' + expected.length + '.');
        }

        return display(output ? 'Выполнено.' : 'Выполнено. Стандартный вывод пуст.');
    }

    function parseRust(data, expected) {
        if (!data || typeof data.success !== 'boolean' || typeof data.exitDetail !== 'string' ||
            typeof data.stdout !== 'string' || typeof data.stderr !== 'string') {
            return result('Сервис вернул неполный или некорректный ответ.');
        }

        const { success, exitDetail, stdout, stderr } = data;
        if (/timed out|timeout/i.test(exitDetail)) {
            return result('Rust Playground остановил выполнение по таймауту.', stdout, stderr);
        }
        if (!success) {
            const status = expected.length ? 'Проверка завершилась с ошибкой.' : 'Rust Playground сообщил об ошибке.';
            return result(status, stdout, stderr);
        }
        if (!expected.length) {
            return result(stdout ? 'Выполнено.' : 'Выполнено. Стандартный вывод пуст.', stdout, stderr);
        }

        const totals = [...stdout.matchAll(/^running (\d+) tests?[ \t]*$/gm)];
        const summaries = [...stdout.matchAll(/^test result: ok\. (\d+) passed; 0 failed; 0 ignored; 0 measured; 0 filtered out(?:;[^\r\n]*)?$/gm)];
        const passed = countExpected(stdout, /^test ([A-Za-z0-9_:]+) \.\.\. ok[ \t]*$/gm, expected);
        if (!passed || totals.length !== 1 || Number(totals[0][1]) !== expected.length ||
            summaries.length !== 1 || Number(summaries[0][1]) !== expected.length) {
            return result('Сервис не подтвердил прохождение всех ожидаемых тестов.', stdout, stderr);
        }
        return result('Проверка пройдена. Тестов: ' + expected.length + '.', stdout, stderr);
    }

    async function execute(language, source, expected, fetcher, controller, timeout) {
        const go = language === 'go';
        const provider = go ? 'Go Playground' : 'Rust Playground';
        const { signal } = controller;
        let timer;
        const stopped = new Promise((_, reject) => {
            signal.addEventListener('abort', () => reject(signal.reason), { once: true });
            timer = setTimeout(() => controller.abort(new DOMException('Execution timeout', 'TimeoutError')), timeout);
        });

        const request = {
            method: 'POST',
            mode: 'cors',
            credentials: 'omit',
            referrerPolicy: 'no-referrer',
            redirect: 'error',
            cache: 'no-store',
            signal
        };
        if (go) {
            request.body = new URLSearchParams({ body: source });
        } else {
            request.headers = { 'Content-Type': 'application/json' };
            request.body = JSON.stringify({
                channel: 'stable', mode: 'debug', edition: '2024', crateType: 'bin',
                tests: expected.length > 0, backtrace: false, code: source
            });
        }

        let response;
        try {
            response = await Promise.race([fetcher(go ? goEndpoint : rustEndpoint, request), stopped]);
            if (!response.ok) {
                if (!go && response.status === 500) {
                    const errorBody = Promise.resolve().then(() => response.json()).catch(() => null);
                    const failure = await Promise.race([errorBody, stopped]);
                    if (typeof failure?.error === 'string' && /^The operation timed out\b/i.test(failure.error)) {
                        return result('Rust Playground остановил выполнение по таймауту.', '', failure.error);
                    }
                }
                return result(`Сервис вернул ошибку HTTP ${response.status}.`);
            }
            const data = await Promise.race([response.json(), stopped]);
            return go ? parseGo(data, expected) : parseRust(data, expected);
        } catch {
            if (signal.reason?.name === 'TimeoutError') return result('Время ожидания ответа истекло.');
            return result(response ? 'Сервис вернул некорректный JSON.' : 'Не удалось получить ответ от ' + provider + '.');
        } finally {
            clearTimeout(timer);
        }
    }

    function makeControls(section) {
        const document = section.ownerDocument;
        const create = (tag, text, attributes = {}) => {
            const element = document.createElement(tag);
            element.textContent = text;
            for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
            return element;
        };

        const controls = create('div', '', { class: 'playground-controls' });
        const editorLabel = create('label', 'Код');
        const editor = create('textarea', '', { spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', wrap: 'off' });
        editorLabel.append(editor);
        const actions = create('div', '', { class: 'playground-actions' });
        const run = create('button', 'Собрать и запустить', { type: 'button' });
        const check = create('button', 'Проверить', { type: 'button' });
        const copy = create('button', 'Скопировать код', { type: 'button' });
        const reset = create('button', 'Сбросить', { type: 'button' });
        actions.append(run, check, copy, reset);
        const notice = create('p', '', { 'data-playground-notice': '' });
        const status = create('p', '', { role: 'status' });
        const copyStatus = create('p', '', { role: 'status' });
        const stdout = create('pre', '', { tabindex: '0', role: 'region', 'aria-label': 'Вывод программы' });
        const stderr = create('pre', '', { tabindex: '0', role: 'region', 'aria-label': 'Диагностика', 'data-playground-stderr': '' });
        stderr.hidden = true;
        controls.append(editorLabel, notice, actions, copyStatus, status, stdout, stderr);
        section.append(controls);
        return { editor, run, check, copy, reset, status, copyStatus, notice, stdout, stderr };
    }

    function mount(section, { location, navigator, fetcher, timeout = defaultTimeout }) {
        const source = section.querySelector(':scope > pre');
        const initial = source?.querySelector('code')?.textContent;
        if (!initial?.trim() || section.querySelector(':scope > .playground-controls')) return;

        const language = section.dataset.playground;
        if (language !== 'go' && language !== 'rust') return;
        const go = language === 'go';
        const provider = go ? 'Go Playground' : 'Rust Playground';
        const format = section.dataset.playgroundFormat || (go ? '' : 'single');
        const pinned = section.querySelector(':scope > template')?.content.querySelector('pre > code')?.textContent;
        const { editor, run, check, copy, reset, status, copyStatus, notice, stdout, stderr } = makeControls(section);
        const expected = (section.dataset.playgroundTests || '').trim().split(/\s+/).filter(Boolean);
        const validPinned = pinned?.trim() && (!go || !pinned.split('\n').some(line => archiveMarker.test(line))) &&
            expected.length > 0 && expected.every(name => (go ? goTestName : rustTestName).test(name)) &&
            new Set(expected).size === expected.length;
        const online = location.protocol === 'https:' && typeof fetcher === 'function';
        let filenames;
        let validSource = format === 'single';
        if (format === 'txtar' && go) {
            try {
                filenames = goFiles(initial);
                validSource = filenames.has('main.go');
            } catch {
                validSource = false;
            }
        }

        let pending;
        let copyVersion = 0;
        editor.value = initial;
        source.hidden = true;
        run.disabled = !(online && validSource);
        check.disabled = run.disabled || !validPinned;

        if (online && validSource) {
            notice.textContent = check.disabled
                ? `При запуске листинг отправляется в ${provider}. Для проверки нужны тесты упражнения.`
                : `При запуске листинг отправляется в ${provider}. При проверке к нему добавляются тесты упражнения.`;
        } else if (validSource) {
            notice.textContent = 'Для локального запуска и проверки следуйте командам главы.';
        } else {
            notice.textContent = 'Листинг доступен для копирования. Формат упражнения не позволяет отправить его на запуск.';
        }

        function show(message, output = '', diagnostics = '', events = []) {
            status.textContent = message;
            stdout.textContent = output;
            if (events.some(event => event.Kind === 'stderr')) {
                stdout.textContent = '';
                let last, stream;
                for (const { Kind, Message } of events) {
                    if (Kind !== last) {
                        const group = section.ownerDocument.createElement('span');
                        group.setAttribute('data-playground-stream', Kind);
                        const label = section.ownerDocument.createElement('span');
                        label.className = 'playground-stream-label';
                        label.textContent = Kind;
                        stream = section.ownerDocument.createElement('span');
                        group.append(label, stream);
                        stdout.append(group);
                        last = Kind;
                    }
                    stream.append(section.ownerDocument.createTextNode(Message));
                }
            }
            stderr.textContent = diagnostics;
            stderr.hidden = !diagnostics;
        }

        function busy(isBusy) {
            for (const button of [run, check]) {
                if (isBusy && !button.disabled) button.setAttribute('aria-disabled', 'true');
                else button.removeAttribute('aria-disabled');
            }
        }

        copy.addEventListener('click', async () => {
            const version = ++copyVersion;
            try {
                await navigator.clipboard.writeText(editor.value);
                if (version === copyVersion) copyStatus.textContent = 'Код скопирован.';
            } catch {
                if (version !== copyVersion) return;
                editor.focus();
                editor.select();
                copyStatus.textContent = 'Код выделен. Нажмите Ctrl+C или ⌘C, чтобы скопировать.';
            }
        });

        reset.addEventListener('click', () => {
            const cancelled = pending;
            pending = undefined;
            cancelled?.abort();
            ++copyVersion;
            editor.value = initial;
            copyStatus.textContent = '';
            busy(false);
            show('Исходный листинг восстановлен.');
        });

        for (const [button, checking] of [[run, false], [check, true]]) {
            button.addEventListener('click', async event => {
                if (!event.isTrusted || button.disabled || pending) return;

                const edited = editor.value;
                if (!edited.trim()) {
                    editor.focus();
                    show('Введите код.');
                    return;
                }
                let body;
                try {
                    if (go) body = requestSource(edited, format, filenames, pinned, checking);
                    else body = checking ? edited + (edited.endsWith('\n') ? '' : '\n') + '\n' + pinned : edited;
                } catch (error) {
                    editor.focus();
                    show(error.message);
                    return;
                }

                const current = new AbortController();
                pending = current;
                busy(true);
                show(`Ожидаем ответ ${provider}…`);
                const response = await execute(language, body, checking ? expected : [], fetcher, current, timeout);
                if (pending !== current) return;

                pending = undefined;
                busy(false);
                show(response.status, response.output, response.diagnostics, response.events);
            });
        }
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { mount };
    } else {
        for (const section of document.querySelectorAll('[data-playground]')) {
            mount(section, { location, navigator, fetcher: typeof fetch === 'function' ? fetch.bind(window) : undefined });
        }
    }
})();
