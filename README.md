# Ecom Core Backend

Core NestJS backend for a white-label Bangladesh ecommerce platform. This app is intended to run once per merchant deployment against that merchant's isolated PostgreSQL database.

## Stack

- NestJS REST API
- PostgreSQL via Prisma
- Redis + BullMQ workers
- Docker Compose for local runtime
- RBAC admin auth with JWT

## Local Setup

```bash
cp .env.example .env
npm install
docker compose up -d postgres redis
npm run prisma:generate
npm run prisma:migrate
npm run db:post-migrate
npm run db:seed
npm run start:dev
```

Health check:

```bash
GET http://localhost:3000/api/health
```

Seeded admin:

```text
identifier: admin@example.com
password: ChangeMe123!
```

## Core Endpoints

| Area | Endpoint |
|---|---|
| Health | `GET /api/health` |
| Admin auth | `POST /api/auth/admin/login` |
| Products | `GET /api/products`, `GET /api/products/:slug`, `POST /api/admin/products` |
| Categories | `GET /api/categories`, `POST /api/admin/categories` |
| Inventory | `GET /api/admin/inventory`, `PATCH /api/admin/inventory` |
| Cart | `POST /api/cart`, `GET /api/cart/:id`, `POST /api/cart/:id/items` |
| Checkout | `POST /api/checkout` |
| Orders | `GET /api/admin/orders`, `GET /api/admin/orders/:id`, `PATCH /api/admin/orders/:id/confirm` |
| Payments | `POST /api/payments/initiate`, `POST /api/webhooks/payments/:provider` |
| Coupons | `GET /api/admin/coupons`, `POST /api/admin/coupons` |
| Shipping | `GET /api/shipping/methods`, `POST /api/admin/orders/:id/book-courier` |
| Analytics | `POST /api/analytics/events`, `GET /api/admin/analytics/summary` |

## Production Notes

- Run one isolated database per merchant.
- Use PgBouncer in transaction pooling mode when merchant count grows.
- Run `prisma migrate deploy` during tenant provisioning, then apply `prisma/post_migrate.sql`.
- Put gateway, courier, SMS, and storage credentials in a secret manager, not in the tenant DB.
- Replace the placeholder payment/courier/SMS processors with provider adapters.
