(function () {
    "use strict";

    const link = document.getElementById("frontend-route-link");
    const detail = document.getElementById("frontend-route-detail");
    const model = globalThis.FrontendRouteModel;

    function updateCard() {
        let read = [];
        try {
            read = model.load(window.localStorage);
        } catch {
            // Access to localStorage itself can be blocked.
        }
        const current = model.describe(read).find(section => section.status === "current");

        if (current && !read.length) {
            link.textContent = "Начать маршрут";
            detail.textContent = "Демонстрационные уроки от HTML до итогового мини-проекта.";
        } else if (current) {
            link.textContent = "Продолжить: " + current.title;
            detail.textContent = "Прочитано уроков: " + read.length + ". В текущем разделе осталось: "
                + (current.total - current.read) + ".";
        } else {
            link.textContent = "Открыть пройденный маршрут";
            detail.textContent = "Маршрут завершён. Прочитано уроков: " + read.length + ".";
        }
    }

    updateCard();
    window.addEventListener("pageshow", updateCard);
})();
