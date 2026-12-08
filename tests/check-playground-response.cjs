const assert = require('node:assert/strict');
const { test } = require('node:test');
const { mount } = require('../playground-inline/playground.js');

// Captured Rust/Go Playground response: go65-test-prog-tehatlas.pro.json.
const goPass = {"Errors": "", "Events": [{"Message": "=== RUN   TestEmbeddedMessage\n--- PASS: TestEmbeddedMessage (0.00s)\nPASS\n", "Kind": "stdout", "Delay": 0}], "Status": 0, "IsTest": true, "TestsFailed": 0};
// Captured Rust/Go Playground response: rust-check-pass.json.
const rustPass = {"success": true, "exitDetail": "Exited with status 0", "stdout": "\nrunning 1 test\ntest editorial_tests::exact_count ... ok\n\ntest result: ok. 1 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s\n\n", "stderr": "   Compiling playground v0.0.1 (/playground)\n    Finished `test` profile [unoptimized + debuginfo] target(s) in 0.53s\n     Running unittests src/main.rs (target/debug/build/playground/21318ea7c341435d/out/playground-21318ea7c341435d)\n"};

class Element {
    constructor(document) {
        this.ownerDocument = document;
        this.attributes = new Map();
        this.children = [];
        this.listeners = new Map();
        this.textContent = '';
    }
    append(...children) { this.children.push(...children); }
    setAttribute(name, value) { this.attributes.set(name, value); }
    removeAttribute(name) { this.attributes.delete(name); }
    addEventListener(name, callback) { this.listeners.set(name, callback); }
    click() { return this.listeners.get('click')({ isTrusted: true }); }
}

function setup(language, responses, timeout = 1000) {
    const go = language === 'go';
    const document = { createElement: () => new Element(document) };
    const root = document.createElement('div');
    root.dataset = {
        playground: language,
        playgroundFormat: 'single',
        playgroundTests: go ? 'TestEmbeddedMessage' : 'editorial_tests::exact_count'
    };
    const pre = textContent => ({ querySelector: () => ({ textContent }) });
    root.querySelector = selector => ({
        ':scope > pre': pre(go ? 'package main\nfunc main() {}\n' : 'fn main() {}\n'),
        ':scope > template': { content: pre(go ? 'package main\n' : '#[cfg(test)] mod editorial_tests {}\n') }
    })[selector];
    const requests = [];
    mount(root, {
        location: { protocol: 'https:' }, navigator: {}, timeout,
        fetcher: async (_, request) => {
            requests.push(request);
            return responses[requests.length - 1];
        }
    });
    const [, , actions, , status, , diagnostics] = root.children[0].children;
    const [, check, , reset] = actions.children;
    return { check, reset, status, diagnostics, requests };
}

const ok = data => ({ ok: true, json: async () => data });
const http500 = read => ({ ok: false, status: 500, json: read });
const pass = 'Проверка пройдена. Тестов: 1.';
const invalid = 'Сервис вернул неполный или некорректный ответ.';
const serverTimeout = 'Rust Playground остановил выполнение по таймауту.';
const clientTimeout = 'Время ожидания ответа истекло.';
const generic500 = 'Сервис вернул ошибку HTTP 500.';

test('full captured Go and Rust checks pass, including zero Go Delay', async () => {
    assert.equal(goPass.Events[0].Delay, 0);
    for (const [language, body] of [['go', goPass], ['rust', rustPass]]) {
        const ui = setup(language, [ok(body)]);
        await ui.check.click();
        assert.equal(ui.status.textContent, pass);
    }
});

test('Go rejects missing, noninteger, negative and nonnumeric event Delay', async () => {
    for (const value of [undefined, -1, 0.5, '0', null]) {
        const event = { ...goPass.Events[0] };
        if (value === undefined) delete event.Delay;
        else event.Delay = value;
        const ui = setup('go', [ok({ ...goPass, Events: [event] })]);
        await ui.check.click();
        assert.equal(ui.status.textContent, invalid, String(value));
    }
});

test('Rust rejects missing and nonstring exitDetail in the captured passing response', async () => {
    for (const value of [undefined, 0, null]) {
        const body = { ...rustPass };
        if (value === undefined) delete body.exitDetail;
        else body.exitDetail = value;
        const ui = setup('rust', [ok(body)]);
        await ui.check.click();
        assert.equal(ui.status.textContent, invalid, String(value));
    }
});

test('Rust reports HTTP 500 server timeout as text and permits a new check', async () => {
    const error = 'The operation timed out: <img src=x onerror=alert(1)>';
    const ui = setup('rust', [http500(async () => ({ error })), ok(rustPass)]);
    await ui.check.click();
    assert.equal(ui.status.textContent, serverTimeout);
    assert.equal(ui.diagnostics.textContent, error);
    assert.equal(ui.diagnostics.children.length, 0);
    assert.equal(ui.diagnostics.hidden, false);
    assert.equal(ui.requests.length, 1);
    assert.equal(ui.check.attributes.has('aria-disabled'), false);

    await ui.check.click();
    assert.equal(ui.status.textContent, pass);
    assert.equal(ui.requests.length, 2);
});

test('ordinary or malformed HTTP 500 remains generic and Go never reads the body', async () => {
    for (const read of [
        async () => ({ error: 'Internal error: timeout budget unavailable' }),
        async () => ({ error: 500 }),
        () => { throw new SyntaxError('Not JSON'); },
        async () => { throw new SyntaxError('Malformed JSON'); }
    ]) {
        const ui = setup('rust', [http500(read)]);
        await ui.check.click();
        assert.equal(ui.status.textContent, generic500);
        assert.equal(ui.diagnostics.textContent, '');
        assert.equal(ui.requests.length, 1);
    }

    let read = false;
    const ui = setup('go', [http500(async () => { read = true; return { error: 'The operation timed out' }; })]);
    await ui.check.click();
    assert.equal(ui.status.textContent, generic500);
    assert.equal(read, false);
});

test('client timeout still bounds a stalled Rust HTTP 500 body', async () => {
    const ui = setup('rust', [http500(() => new Promise(() => {}))], 25);
    await ui.check.click();
    assert.equal(ui.status.textContent, clientTimeout);
    assert.equal(ui.requests[0].signal.aborted, true);
    assert.equal(ui.requests.length, 1);
});

test('reset aborts an in-flight Rust request without publishing stale diagnostics', async () => {
    let finish;
    const response = new Promise(resolve => { finish = resolve; });
    const ui = setup('rust', [response]);
    const pending = ui.check.click();
    await ui.reset.click();
    finish(http500(async () => ({ error: 'The operation timed out' })));
    await pending;
    assert.equal(ui.status.textContent, 'Исходный листинг восстановлен.');
    assert.equal(ui.diagnostics.textContent, '');
    assert.equal(ui.requests[0].signal.aborted, true);
});
