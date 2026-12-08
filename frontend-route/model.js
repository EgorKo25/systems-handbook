(function () {
    "use strict";

    const storageKey = "tehatlas.frontend-route.demo.v1";
    const sections = [
        {
            id: "html",
            title: "HTML и семантика",
            lessons: [
                {
                    id: "html-structure",
                    title: "Структура HTML-документа",
                    body: "Найдите в HTML заголовок документа и основную область страницы. Заголовок во вкладке берётся из title, а в main находится основное содержимое.",
                },
                {
                    id: "html-headings",
                    title: "Иерархия заголовков",
                    body: "Разделите страницу на темы с помощью заголовков. Подраздел уровня h3 относится к ближайшему предшествующему заголовку h2.",
                },
                {
                    id: "html-controls",
                    title: "Ссылки и кнопки",
                    body: "Используйте ссылку для перехода по адресу и кнопку для действия на текущей странице. Оба элемента доступны с клавиатуры.",
                },
                {
                    id: "html-form",
                    title: "Подписи полей формы",
                    body: "Свяжите label с полем через одинаковые значения for и id. Нажатие на подпись переведёт фокус в текстовое поле.",
                },
            ],
        },
        {
            id: "css",
            title: "CSS и адаптивная раскладка",
            lessons: [
                {
                    id: "css-layout",
                    title: "Гибкая раскладка",
                    body: "Расположите карточки в сетке и сравните, как они занимают свободное место при разных размерах окна.",
                },
                {
                    id: "css-responsive",
                    title: "Раскладка на узком экране",
                    body: "Сравните строку карточек на широком экране с одной колонкой на узком. Проверьте, помещаются ли самые длинные подписи.",
                },
            ],
        },
        {
            id: "javascript",
            title: "JavaScript и DOM",
            lessons: [
                {
                    id: "js-events",
                    title: "События интерфейса",
                    body: "Добавьте обработчик нажатия кнопки и проследите, какой элемент меняется после этого события.",
                },
                {
                    id: "js-dom",
                    title: "Изменение текста на странице",
                    body: "Обновите подпись счётчика через textContent после изменения значения в JavaScript.",
                },
            ],
        },
        {
            id: "requests",
            title: "Запросы и состояния интерфейса",
            lessons: [
                {
                    id: "requests-loading",
                    title: "Загрузка списка через fetch",
                    body: "Пока fetch загружает список, покажите сообщение о загрузке. Когда ответ получен, отобразите карточки или сообщение о пустом списке.",
                },
                {
                    id: "requests-error",
                    title: "Ошибка и повтор",
                    body: "При ошибке оставьте пользователю понятное сообщение и кнопку повторного запроса.",
                },
            ],
        },
        {
            id: "project",
            title: "Итоговый мини-проект",
            lessons: [
                {
                    id: "project-catalog",
                    title: "Каталог с фильтром",
                    body: "Соберите страницу каталога с фильтром. Для пустой выдачи выведите сообщение и кнопку очистки фильтра.",
                },
                {
                    id: "project-check",
                    title: "Проверка каталога",
                    body: "Пройдите каталог с клавиатуры и проверьте, что при узком окне все элементы остаются доступны.",
                },
            ],
        },
    ];

    function normalize(read) {
        const supplied = new Set(Array.isArray(read) ? read : []);
        const valid = [];

        for (const section of sections) {
            const ids = section.lessons.map(lesson => lesson.id);
            const completed = ids.filter(id => supplied.has(id));
            valid.push(...completed);
            if (completed.length !== ids.length) {
                break;
            }
        }

        return valid;
    }

    function load(storage) {
        try {
            return normalize(JSON.parse(storage.getItem(storageKey)));
        } catch {
            return [];
        }
    }

    function save(storage, read) {
        try {
            storage.setItem(storageKey, JSON.stringify(normalize(read)));
            return true;
        } catch {
            return false;
        }
    }

    function describe(read) {
        const marked = new Set(normalize(read));
        let nextAvailable = true;

        return sections.map(section => {
            const total = section.lessons.length;
            const count = section.lessons.filter(lesson => marked.has(lesson.id)).length;
            let status = "locked";
            if (nextAvailable) {
                status = count === total ? "complete" : "current";
                nextAvailable = status === "complete";
            }

            return {
                ...section,
                read: count,
                total,
                percent: Math.round(count / total * 100),
                status,
            };
        });
    }

    function markRead(read, lessonId) {
        const valid = normalize(read);
        const current = describe(valid).find(section => section.status === "current");

        if (valid.includes(lessonId) || !current?.lessons.some(lesson => lesson.id === lessonId)) {
            return valid;
        }

        return normalize([...valid, lessonId]);
    }

    const model = { sections, load, save, describe, markRead };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = model;
    } else {
        globalThis.FrontendRouteModel = model;
    }
})();
