"""Rust reader configuration. Publication requires an explicit registry entry."""
CONFIG = dict(
    short='Rust',
    title='Rust: первая программа',
    description='Подсчёт заявок, тесты с Cargo и владение текстом очереди.',
    revision='8 декабря 2026',
    sections=[
        ('Начало', ['00-route']),
        ('Очередь заявок', ['rust-01-ready-queue', 'rust-02-ownership']),
        ('Справочник', ['99-glossary']),
    ],
    base_terms=[],
    term_modules=['reference'],
    diagram_modules=[],
    blurb='Проверьте счётчик заявок тремя тестами и сохраните доступ к очереди после вызова функции.',
)
