# YZY · Лабораторні №7 і №8

React-фронтенд використовує власний Node.js/Express API.

## Лабораторна №8 · Тести Cypress і покриття коду

Компонентні тести перевіряють авторизацію, навігацію, пошук, плейлісти, уподобання та керування плеєром. Тести знаходяться в [cypress/component](cypress/component).

Запусти з кореня проєкту.

```powershell
npm ci
npm run test:component
```

У терміналі Cypress покаже результати тестів і підсумок **Coverage summary**. У перевіреному прогоні пройшли **69 тестів**, які виконали код у всіх **22 JSX-файлах компонентів і провайдера**.

| Показник   | Покриття |
| ---------- | -------: |
| Рядки      |   93,66% |
| Інструкції |   92,24% |
| Функції    |   91,11% |
| Гілки      |   87,86% |

Окремо команда `npm run test:e2e` запускає 28 наскрізних тестів із тимчасовим JSON-сховищем.

## Лабораторна №7 · PostgreSQL

У цю папку проєкту додано інтеграцію з PostgreSQL 18. База даних зберігає каталог треків, акаунти, сесії, користувацькі плейлісти та вподобання.

- [backend/src/storage/schema.sql](backend/src/storage/schema.sql) — SQL-схема з таблицями та зв’язками між ними.
- [backend/src/storage/postgres-store.js](backend/src/storage/postgres-store.js) — підключення Express до PostgreSQL, запити до бази та імпорт даних із JSON.
- [compose.yaml](compose.yaml) — конфігурація для локального запуску PostgreSQL через Docker. Дані зберігаються в томі `postgres_data`.
- [.env.example](.env.example) — приклад налаштування `DATABASE_URL` для підключення до бази.

### Запуск із PostgreSQL

Запусти Docker Desktop і виконай ці команди в PowerShell із кореня проєкту.

```powershell
npm ci
Copy-Item .env.example .env.local
docker compose up -d --wait
npm run dev
```

У терміналі з’явиться адреса фронтенду. Відкрий на цій адресі шлях `/api/docs` для Swagger. У журналі Express має з’явитися `Storage: PostgreSQL`.

Якщо PostgreSQL уже встановлено, створи в ньому окрему порожню базу для YZY та вкажи її `DATABASE_URL` у `.env.local` або як змінну середовища. Користувач БД має мати право створювати таблиці. Express створить таблиці, завантажить каталог і підготує демоакаунти під час запуску. Якщо `DATABASE_URL` відсутня, Express використовує локальний JSON.

При першому запуску з PostgreSQL наявний файл `backend/data/db.json` (або старий `server/data/db.json` чи `server/data/mock-db.json`) переноситься в нову БД однією транзакцією. Переносяться акаунти, чинні сесії, приватні плейлісти й уподобання. Посилання на треки, яких уже немає в каталозі, пропускаються. Початковий JSON зберігається. `docker compose down` зупиняє контейнер і залишає дані в іменованому томі.

### Перевірка API та PostgreSQL

```powershell
npm run test:api
$env:TEST_DATABASE_URL = 'postgresql://yzy:yzy_local_dev@127.0.0.1:5433/yzy'
npm run test:db
```

Тест PostgreSQL створює окрему тимчасову схему в указаній БД і видаляє її після завершення.
