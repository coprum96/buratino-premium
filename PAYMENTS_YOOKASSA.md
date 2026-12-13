# Оплата через ЮKassa

Разовая покупка полного доступа (главы 3+) за **299 ₽**.

## Как работает

1. Пользователь нажимает «Купить доступ» на paywall.
2. `POST /api/payment/create` создаёт платёж в ЮKassa (сумма только на сервере).
3. Редирект на страницу оплаты ЮKassa (карты, СБП и др.).
4. После оплаты возврат на `/?payment=return`.
5. Фронт вызывает `GET /api/payment/status` и при `paid: true` ставит `accessStatus = 'paid'`.
6. Webhook `POST /api/payment/webhook` — для логов (и будущей записи в БД).

Доступ сохраняется в `localStorage` (`gd_access_v1`).

## Переменные окружения

В корневом `.env` (локально) и в Vercel → Settings → Environment Variables:

```env
YOOKASSA_SHOP_ID=your_shop_id
YOOKASSA_SECRET_KEY=your_secret_key

# Прод-домены для return_url (через запятую)
PAYMENT_RETURN_ORIGINS=https://www.золотойдетектор.рф,https://www.xn--d1acafkjcxbafysec.xn--p1ai,https://золотойдетектор.рф,https://xn--d1acafkjcxbafysec.xn--p1ai
```

Опционально, если API на другом домене:

```env
VITE_PAYMENT_API_URL=https://your-api-host
```

Секретный ключ **никогда** не должен попадать в `VITE_*`.

## Локальная разработка

```bash
npm run dev
```

Vite middleware поднимает те же `/api/payment/*` маршруты (см. `vite-plugin-yookassa-api.ts`).

Нужен тестовый магазин ЮKassa: [документация тестового режима](https://yookassa.ru/developers/payment-acceptance/testing-and-going-live/testing).

## Продакшен (Vercel)

1. Задеплоить проект.
2. Добавить `YOOKASSA_SHOP_ID` и `YOOKASSA_SECRET_KEY`.
3. В кабинете ЮKassa указать HTTP-уведомления:
   `https://www.xn--d1acafkjcxbafysec.xn--p1ai/api/payment/webhook`
4. Событие: `payment.succeeded`.

## Файлы

| Путь | Назначение |
|------|------------|
| `api/_lib/yookassa.ts` | Клиент API ЮKassa |
| `api/payment/create.ts` | Создание платежа |
| `api/payment/status.ts` | Проверка статуса |
| `api/payment/webhook.ts` | Уведомления ЮKassa |
| `src/utils/accessControl.ts` | Фронтовые вызовы + persist |
| `src/components/Paywall.tsx` | UI оплаты |

## Цена

Сумма задана в `api/_lib/yookassa.ts` → `FULL_ACCESS_PRODUCT.amount`  
и для UI в `src/utils/accessControl.ts` → `FULL_ACCESS_PRICE_RUB`.  
Меняйте оба места вместе.
