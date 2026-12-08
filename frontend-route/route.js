(function () {
    "use strict";

    const model = globalThis.FrontendRouteModel;
    let storage;
    try {
        storage = window.localStorage;
    } catch {
        storage = null;
    }

    const readIds = new Set(model.load(storage));
    let selectedId;
    let displayedSection;
    let storageFailed = !storage;

    const tree = document.getElementById("route-tree");
    const status = document.getElementById("route-status");
    const title = document.getElementById("section-title");
    const progress = document.getElementById("section-progress");
    const count = document.getElementById("section-count");
    const lessons = document.getElementById("section-lessons");
    const storageNote = document.getElementById("route-storage");
    const networkReading = document.getElementById("network-reading");
    const nextButton = document.getElementById("next-section");

    function element(tag, text, className) {
        const node = document.createElement(tag);
        node.textContent = text;
        if (className) {
            node.className = className;
        }
        return node;
    }

    function setSectionHash() {
        const hash = "#" + selectedId;
        if (location.hash !== hash) {
            try {
                history.replaceState(null, "", hash);
            } catch {
                location.hash = hash;
            }
        }
    }

    function chooseSection(id) {
        selectedId = id;
        render();
        setSectionHash();
        title.focus();
    }

    const nodes = model.sections.map(section => {
        const item = element("li", "", "route-node");
        const button = element("button", "", "route-node-button");
        button.type = "button";
        button.addEventListener("click", () => chooseSection(section.id));
        const locked = element("div", "", "route-node-label");
        item.append(button, locked);
        const states = [button, locked].map(node => {
            const name = element("span", section.title, "node-title");
            const state = element("span", "", "node-state");
            node.append(name, element("span", "Демонстрационный урок", "node-demo"), state);
            return state;
        });
        tree.append(item);
        return { item, button, locked, states };
    });

    function markRead(lessonId) {
        if (readIds.has(lessonId)) {
            return;
        }

        const marked = model.markRead([...readIds], lessonId);
        if (!marked.includes(lessonId)) {
            return;
        }
        readIds.add(lessonId);
        storageFailed = !model.save(storage, marked);
        render();
    }

    function createLesson(lesson) {
        const item = element("li", "", "lesson");
        const heading = element("h3", lesson.title);
        heading.id = "lesson-" + lesson.id;
        const action = element("button", "", "mark-read");
        action.type = "button";
        action.id = "mark-" + lesson.id;
        action.dataset.lessonId = lesson.id;
        action.setAttribute("aria-labelledby", action.id + " " + heading.id);
        action.addEventListener("click", () => markRead(lesson.id));
        const demo = element("span", "Демонстрационный урок", "lesson-demo");
        heading.prepend(demo);
        item.append(heading, element("p", lesson.body), action);
        return item;
    }

    function render() {
        const sections = model.describe([...readIds]);
        const current = sections.find(section => section.status === "current");
        const selected = sections.find(section => section.id === selectedId && section.status !== "locked")
            || current || sections.at(-1);
        selectedId = selected.id;

        let read = 0;
        let total = 0;
        sections.forEach((section, index) => {
            const { item, button, locked, states } = nodes[index];
            item.dataset.status = section.status;
            item.dataset.connector = { complete: "solid", current: "dashed", locked: "future" }[section.status];
            button.hidden = section.status === "locked";
            locked.hidden = !button.hidden;
            button.setAttribute("aria-pressed", String(section.id === selectedId));
            if (section.status === "current") {
                button.setAttribute("aria-current", "step");
            } else {
                button.removeAttribute("aria-current");
            }
            const label = section.status === "locked"
                ? "Откроется после завершения раздела „" + sections[index - 1].title + "“"
                : "Прочитано " + section.read + " из " + section.total + " уроков · " + section.percent + "%";
            const availability = { complete: "Пройден. ", current: "Доступен. ", locked: "Закрыт. " };
            states.forEach(state => { state.textContent = availability[section.status] + label; });
            read += section.read;
            total += section.total;
        });

        const summary = current
            ? "Прочитано " + read + " из " + total + " уроков. Сейчас доступен раздел «" + current.title
                + "». Осталось уроков в разделе: " + (current.total - current.read) + "."
            : "Маршрут завершён. Прочитано " + total + " из " + total + " уроков.";
        if (status.textContent !== summary) {
            status.textContent = summary;
        }

        title.textContent = selected.title;
        progress.value = selected.percent;
        count.textContent = selected.read + " из " + selected.total + " · " + selected.percent + "%";

        if (displayedSection !== selected.id) {
            lessons.replaceChildren(...selected.lessons.map(createLesson));
            displayedSection = selected.id;
        }
        lessons.querySelectorAll("button[data-lesson-id]").forEach(action => {
            const marked = readIds.has(action.dataset.lessonId);
            action.textContent = marked ? "Прочитано" : "Отметить прочитанным";
            if (marked) {
                action.setAttribute("aria-disabled", "true");
                action.tabIndex = -1;
            } else {
                action.removeAttribute("aria-disabled");
                action.tabIndex = 0;
            }
        });

        const following = sections[sections.indexOf(selected) + 1];
        nextButton.hidden = selected.status !== "complete" || !following || following.status === "locked";
        networkReading.hidden = selected.id !== "requests";
        if (!nextButton.hidden) {
            nextButton.setAttribute("aria-label", "Открыть следующий раздел: " + following.title);
            nextButton.onclick = () => chooseSection(following.id);
        }
        storageNote.hidden = !storageFailed;
        storageNote.textContent = "Хранилище недоступно. Прогресс сохранится только до закрытия или обновления страницы.";
    }

    selectedId = location.hash.slice(1);
    render();
    setSectionHash();
    window.addEventListener("hashchange", () => {
        if (location.hash !== "#main") {
            selectedId = location.hash.slice(1);
            render();
        }
    });
})();
