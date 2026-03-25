# Нейрон.net — План реализации и корректировок

**Дата:** 11 марта 2026  
**Цель:** Полный пользовательский путь: регистрация → подтверждение почты → ЛК → подписка с привязкой карты → генерация API-ключа → скачивание OpenClaw

---

## Текущее состояние (проверено на neiron.net)

| Шаг | Статус | Проблемы |
|-----|--------|----------|
| Регистрация | ✅ Работает | Нет подтверждения email |
| Вход | ✅ Работает | — |
| Личный кабинет | ✅ Работает | Нет скачивания OpenClaw |
| Подписка (ЮKassa) | ✅ Работает | — |
| Выбор тарифа | ✅ Работает | — |
| Генерация API-ключа | ✅ Работает | — |
| Панель подключения | ✅ Работает | Ссылка app.neiron.net не настроена |
| Бэкенд (AI gateway) | ✅ Работает | AI-провайдеры не подключены |
| Документы (юр.) | ⚠️ Частично | Расхождения с doc/ |

---

## ФАЗА 1: Подтверждение email (критично)

### 1.1 Бэкенд: настроить email-верификацию в Better Auth

**Файл:** src/lib/auth.ts

Better Auth поддерживает emailVerification из коробки. Нужно добавить:

- emailAndPassword.requireEmailVerification: true
- emailVerification.sendOnSignUp: true
- emailVerification.autoSignInAfterVerification: true
- emailVerification.sendVerificationEmail — async-функция отправки письма
- emailAndPassword.sendResetPassword — async-функция отправки письма сброса пароля

### 1.2 Создать email-транспорт

**Новый файл:** src/lib/email.ts

Варианты:
- **Resend** (рекомендую) — простейший API, бесплатно до 100 писем/день
- Nodemailer + SMTP (Яндекс.Почта для домена или mailbox@predictspace.com)

Используем Resend: npm install resend

Функция sendEmail({ to, subject, html }) отправляет от имени "Нейрон <noreply@neiron.net>"

### 1.3 Шаблоны писем

**Новый файл:** src/lib/email-templates.ts

Два шаблона:
- verifyEmailTemplate(url) — «Подтвердите ваш email»
- resetPasswordTemplate(url) — «Сброс пароля»

Минимальный HTML с логотипом, кнопкой и ссылкой.

### 1.4 Фронт: страница верификации

**Новый файл:** src/pages/verify-email.astro

- Показывает сообщение «Проверьте почту» после регистрации
- Обрабатывает callback от Better Auth (/api/auth/verify-email?token=...)

### 1.5 Фронт: уведомление в дашборде

**Файл:** src/pages/dashboard.astro

Если user.emailVerified === false — показать баннер:
"⚠️ Email не подтверждён. Проверьте почту или отправить повторно."

Без подтверждённого email блокировать создание подписки и API-ключей.

### 1.6 Фронт: обновить AuthModal

**Файл:** src/components/AuthModal.astro

После успешной регистрации — вместо редиректа на /dashboard показать экран «Проверьте почту» с кнопкой повторной отправки.

### 1.7 Env-переменные

Добавить в docker-compose.yml (neiron-deploy):
  RESEND_API_KEY: ${RESEND_API_KEY:-}

---

## ФАЗА 2: Скачивание OpenClaw (клиентское приложение)

### 2.1 Дашборд: вкладка «Подключение» — добавить скачивание

**Файл:** src/pages/dashboard.astro (панель panel-connect)

Текущее состояние: инструкции по подключению через app.neiron.net (веб).
Нужно добавить: секцию скачивания десктопного приложения.

- Кнопки: Windows (.exe), macOS (.dmg), Linux (.AppImage)
- Ссылка на веб-версию: /panel/

### 2.2 Создать директорию для загрузок

  public/downloads/ — разместить бинарники OpenClaw

Или: хранить на CDN/GitHub Releases и ссылаться оттуда.

### 2.3 API endpoint для проверки последней версии

**Новый файл:** src/pages/api/app/version.ts

GET /api/app/version → { version, downloads: { windows, macos, linux } }

### 2.4 Настроить app.neiron.net → /panel/

Сейчас app.neiron.net не резолвится. Два варианта:
- A) DNS CNAME app.neiron.net → сервер, nginx location
- B) Использовать путь neiron.net/panel/ (уже настроен в nginx на порт 4322)

Рекомендация: вариант B проще — поменять ссылки в dashboard на /panel/.

---

## ФАЗА 3: Документы — приведение в соответствие с doc/

### 3.1 Политика конфиденциальности (privacy.astro)

**Статус:** ✅ Полностью соответствует doc/05_Политика_конфиденциальности.docx

Все разделы, реквизиты, контакты идентичны. Исправлений не требуется.

### 3.2 Пользовательское соглашение (agreement.astro)

**Статус:** ✅ Полностью соответствует doc/09_Пользовательское_соглашение_агента.docx

Все 8 разделов, контакты, команды управления идентичны.

### 3.3 Публичная оферта (offer.astro)

**Статус:** ⚠️ Нет соответствующего документа в doc/

Оферта создана для SaaS-подписки neiron.net, но в папке doc/ нет аналога.

**Действия:**
- Создать doc/Публичная_оферта_neiron.docx из текущего offer.astro (для архива)
- Добавить в оферту полные реквизиты из doc/:
  - Юридический адрес: 353905, Краснодарский край, г. Новороссийск, наб. Адмирала Серебрякова, д.49
  - Телефон: +7 (981) 150-37-63
  - Юридический email: mailbox@predictspace.com
  - Поддержка: help@neiron.net

### 3.4 Согласие на обработку ПД (AuthModal)

**Статус:** ✅ Чекбокс есть, текст корректный

### 3.5 Таблица расхождений в контактах

| Место | Email | Нужно |
|-------|-------|-------|
| privacy.astro | mailbox@predictspace.com | ✅ Совпадает с doc |
| agreement.astro | mailbox@predictspace.com | ✅ Совпадает с doc |
| offer.astro | help@neiron.net | ⚠️ Добавить mailbox@predictspace.com |
| Footer | help@neiron.net | ✅ OK (поддержка) |
| CTA | sales@neiron.net | ✅ OK (продажи) |

---

## ФАЗА 4: Корректировки фронтенда

### 4.1 Страница сброса пароля

**Новый файл:** src/pages/reset-password.astro

Better Auth отправляет ссылку на /reset-password?token=...
Нужна страница с формой нового пароля.

### 4.2 Dashboard: блокировка без подтверждённого email

**Файл:** src/pages/dashboard.astro

В initDashboard() добавить проверку user.emailVerified.
Показать баннер и заблокировать подписку/ключи.

### 4.3 Dashboard: ссылка app.neiron.net → /panel/

**Файл:** src/pages/dashboard.astro

Заменить все https://app.neiron.net на /panel/ (или настроить DNS).

### 4.4 Мобильное меню — анимация

**Файл:** src/components/Header.astro

Добавить transition-all duration-200 для плавного открытия мобильного меню.

---

## ФАЗА 5: Корректировки бэкенда (neiron-backend)

### 5.1 Подключить AI-провайдеров

**Файл:** neiron-deploy/docker-compose.yml

Сейчас: "anthropic":"not configured","openai":"not configured"

Добавить в .env (neiron-deploy):
  ANTHROPIC_API_KEY=sk-ant-...
  OPENAI_API_KEY=sk-...

### 5.2 CRON: списание подписок

**Файл:** scripts/charge-subscriptions.ts

Скрипт уже существует и использует Prisma. Нужно:
- Настроить cron-задачу (systemd timer или node-cron внутри контейнера)
- Запускать ежедневно в 10:00 MSK

### 5.3 Webhook ЮKassa — проверить в проде

После привязки карты webhook payment.waiting_for_capture должен:
1. Сохранить payment_method_id
2. Отменить hold
Код есть, нужно протестировать с реальным webhook.

---

## ФАЗА 6: Тестирование на neiron.net

### Чеклист

- [ ] Регистрация нового пользователя
  - [ ] Валидация email (формат)
  - [ ] Валидация пароля (мин. 6 символов)
  - [ ] Чекбокс согласия обязателен
  - [ ] Ошибка при дублировании email
  - [ ] Письмо подтверждения приходит
  - [ ] Ссылка в письме работает
  - [ ] После подтверждения — автовход

- [ ] Вход
  - [ ] Корректный вход
  - [ ] Неверный пароль — ошибка
  - [ ] «Забыли пароль» — письмо приходит
  - [ ] Ссылка сброса пароля работает

- [ ] Личный кабинет
  - [ ] Обзор — имя, email, статус
  - [ ] Баннер «Email не подтверждён» (если нет)
  - [ ] Смена имени работает
  - [ ] Смена пароля работает

- [ ] Подписка
  - [ ] «Начать бесплатно» (Стандарт) → модал → ЮKassa
  - [ ] «Начать бесплатно» (Бизнес) → цена 30000
  - [ ] Привязка карты проходит
  - [ ] Возврат на /success
  - [ ] Статус trial в ЛК

- [ ] API-ключи
  - [ ] Создание ключа (с подпиской)
  - [ ] Ключ показан один раз
  - [ ] Список ключей
  - [ ] Удаление ключа
  - [ ] Без подписки — ошибка 403

- [ ] Подключение / Скачивание
  - [ ] Инструкция видна
  - [ ] Скачивание OpenClaw работает
  - [ ] Веб-панель (/panel/) открывается

- [ ] Документы
  - [ ] /offer — полные реквизиты, все тарифы
  - [ ] /agreement — соответствует doc/09
  - [ ] /privacy — соответствует doc/05
  - [ ] Ссылки из footer работают

- [ ] Мобильная версия
  - [ ] Меню, регистрация, дашборд

---

## ПРИОРИТЕТЫ

### Обязательно перед запуском (блокеры):
1. **Email-верификация** (Фаза 1) — без неё спам-регистрации
2. **Документы** (Фаза 3) — юридическое соответствие
3. **AI-провайдеры** (5.1) — без них бэкенд бесполезен
4. **Скачивание OpenClaw** (Фаза 2) — ключевой UX-путь

### Важно (первая неделя):
5. Страница сброса пароля (4.1)
6. CRON для списаний (5.2)
7. app.neiron.net / /panel/ (2.4)

### Позже:
8. Визуальные улучшения (4.4)
9. Тестирование webhook ЮKassa (5.3)
10. Яндекс.Метрика

---

## Структура изменений

### Новые файлы:
- src/lib/email.ts — отправка email (Resend/SMTP)
- src/lib/email-templates.ts — HTML-шаблоны писем
- src/pages/verify-email.astro — страница «Проверьте почту»
- src/pages/reset-password.astro — форма сброса пароля
- src/pages/api/app/version.ts — API версии приложения
- public/downloads/ — бинарники OpenClaw

### Изменяемые файлы:
- src/lib/auth.ts — emailVerification, sendResetPassword
- src/components/AuthModal.astro — экран «Проверьте почту» после регистрации
- src/pages/dashboard.astro — баннер верификации, скачивание, /panel/
- src/pages/offer.astro — полные реквизиты (адрес, телефон, юр. email)
- package.json — +resend (или nodemailer)
- docker-compose.yml (deploy) — RESEND_API_KEY, AI-ключи
