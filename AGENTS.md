# Publication and authorship

Open a pull request against `main` for each task and release batch. Merge only
after the required `build` check passes and the applicable independent
reviews and publication admission are confirmed. The merge into `main` triggers
artifact creation and automatic deployment.

Use GitHub noreply identity for every commit in this public repository:

- Name: `EgorKo25`
- Email: `77259232+EgorKo25@users.noreply.github.com`

Check both author and committer before pushing. Do not use an email inherited
from a work repository, system configuration or environment variables. Keep this
configuration local to this repository; do not change the user's work identity
globally. The user explicitly requested this privacy rule.

Write original teaching text and examples. The paid course is a topic reference;
do not copy its lessons, exercises or images into this public handbook.

Build maintained volumes with `python3 scripts/build_library.py`. Export only
through `scripts/prepare_site.py`; private deployment instructions and untracked
files must not enter Pages or the portable reading copy.

`published-volumes.json` is the explicit publication allowlist used by the
build, shared dictionary, export, and reader checks. Register a new volume only
after its sources and labs have been reviewed. A working directory or a
`volume_config.py` alone must not grant publication permission. Add new learning
directions to `scripts/library_structure.py` without presenting them as ready.

# Teaching prose

Introduce the problem a tool solves and its basic objects before configuration.
Explain a new term at its first use; a glossary link supplements that explanation.
Before a command, establish the working directory, files, permissions and purpose.
After it, explain the expected result and what caused it.

Replace vague assurances, repetitive contrasts and abstract metaphors with the
actual actors, representations, operations and state changes. Keep the technical
depth. Do not add deliberate mistakes, invented personal experience or informal
filler to make prose appear human. Read revised chapters in sequence, including
their diagrams and examples; passing structural checks does not establish that
an explanation is clear or complete.

## Обязательный редакционный стандарт Энциклопедии

Действует для всех авторов и редакторов с 1 декабря 2026 года. По стандарту вычитываются все уже написанные главы, включая опубликованные и подготовленные к выпуску. Каждая новая глава и каждая редакционная правка проходят эту проверку до сдачи.

### Обязанности автора

1. Начните с понятия, задачи или вопроса читателя. Уберите вводные обещания, повторные выводы и фразы, которые ещё раз проговаривают понятную мысль.
2. Объясните механизм. Кто выполняет действие, какие данные получает, что изменяет, при каких условиях и как увидеть результат? Вместо общей оценки дайте проверяемый факт, рабочий пример, ограничение или типичный сбой. Цифры, детали и причинные связи должны следовать из источника, расчёта или опыта.
3. Перестройте объяснение, если его порядок задан шаблоном и читателю приходится угадывать промежуточный шаг. Замены слов и знаков для этого недостаточно. Введите термины к первому употреблению. Проверьте код и команды в указанном окружении. Для спорного или зависящего от версии утверждения укажите первичный источник, версию и раздел.
4. Проверяйте смысл абзаца. Если он не добавляет объяснения, факта, примера или следствия, удалите его или объедините с соседним. Оценку дают по тексту и предметным доказательствам. Оценка детектора ИИ не служит основанием для правки или приёмки.

Автор перечитывает собранную главу целиком с рисунками, подписями, словарём и упражнениями. Он прикладывает перечень изменённых глав и проверенных примеров. Для воспроизведения указывает вход, среду и версию, ожидаемый и фактический результат. Для статической сверки или расчёта прикладывает исходник и ход проверки. Предпосылки и границы результата должны быть видны читателю.

### Вычитка написанных глав и приёмка

Управляющий распределяет среди действующих редакторов все написанные главы по непересекающимся пакетам. В рабочей карте отражаются том, глава, исходник и читательский якорь, версия, исполнитель, статус, ссылка на отчёт и принимающий. Для прежней точечной проверки сохраняйте её границу. Полный проход засчитывается после чтения всей главы с соседним контекстом и проверки применимых примеров.

Редактор указывает точную фразу и место, что читателю приходится додумывать, и какую правку требуется внести. При структурной проблеме автор переписывает ход объяснения. В отчёте отдельно видны главы, переписанные по смыслу, прочитанные главы без правок и примеры с результатами проверок. К каждому изменению привязываются PR и независимая квитанция. Выпуск фиксируется отдельно.

Авторское соблюдение обязательно. Независимый редактор возвращает несоответствие как `FIX REQUIRED` с точным местом и критерием повторной проверки. Управляющий принимает исправленный текст после повторного чтения. До закрытия замечаний текстовый PR остаётся черновиком. Для каждого PR, меняющего читательский текст, выделенный независимый ревьюер получает итоговый экспорт и сдаёт отдельную пятую квитанцию «Ревью нейротекста». В ней указаны полные head и base, файл и якорь итогового HTML, проверенный объём, находки, исправления и статус. Сохраняйте draft до принятого PASS и закрытия находок. При смене head или base нужна явная независимая сверка актуальных фрагментов на новой паре. Для служебного PR допускается обоснованное N/A на точной паре после подтверждения отсутствия читательской дельты.

### Источники и ориентиры

StoryScope v6 исследует художественную прозу. Для Энциклопедии берём редакторский принцип проверки устройства текста. Результаты исследования о художественной прозе не служат критериями для технических глав. [Статья](https://arxiv.org/abs/2604.03136v6) · [PDF](https://arxiv.org/pdf/2604.03136v6)

Берём приёмы объяснения из книг ниже. Текст и примеры пишем для нашей главы. Технические утверждения и код сверяем с архитектурой, версиями и инструментами нашей главы.

- Эндрю Таненбаум и соавторы. Переход от уровней и отдельных механизмов к работе всей системы. [Архитектура компьютера](https://www.pearson.com/en-us/pearsonplus/p/9780137618446.html) · [Современные операционные системы](https://www.pearson.com/en-us/pearsonplus/p/9780137618880.html) · [Компьютерные сети](https://www.pearson.com/en-us/subject-catalog/p/Tanenbaum-Computer-Networks-5th-Edition/P200000003188/9780136764052)
- Виктор и Наталья Олифер. Связь общего принципа с конкретным протоколом. [Компьютерные сети. Принципы, технологии, протоколы](https://www.piter.com/collection/top-100/product/kompyuternye-seti-printsipy-tehnologii-protokoly-7-e-izdanie)
- Алан Донован и Брайан Керниган. Свойства языка через короткие программы. [Язык программирования Go](https://www.gopl.io/)
- Тейва Харсаньи. Ошибка, её причина и проверка исправления. [100 ошибок в Go и как их избежать](https://www.manning.com/books/100-go-mistakes-and-how-to-avoid-them)
- Томас Кормен и соавторы. Постановка задачи, корректность и сложность. [Алгоритмы: построение и анализ](https://mitpress.mit.edu/9780262046305/introduction-to-algorithms/)
- Олег Калашников. От команды и регистров к работающему примеру. [Ассемблер — это просто. Учимся программировать](https://bhv.ru/product/assembler-eto-prosto-uchimsya-programmirovat-2-e-izd/)
