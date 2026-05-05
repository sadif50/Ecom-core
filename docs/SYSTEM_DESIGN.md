# White-Label Ecommerce Platform System Design

This document captures the implementation-focused system design for a Bangladesh merchant-focused white-label ecommerce platform.

## Business Model

- Build the platform once and sell repeatedly to multiple merchants.
- Merchants pay 50,000+ BDT one-time setup fee.
- Merchants do not receive source code access.
- Merchants do not receive infrastructure or server access.
- Platform owner controls deployment, hosting, maintenance, and upgrades.
- Merchants pay recurring yearly hosting and maintenance fees.

## Target Merchant Architecture

Each merchant receives:

- Separate frontend deployment
- Separate backend deployment
- Separate PostgreSQL database
- Separate storage bucket or folder
- Separate domain

Recommended default model:

```text
One codebase
Many isolated merchant deployments
One database per merchant
One storage namespace per merchant
Central platform control plane
```

## High-Level Architecture

```mermaid
flowchart LR
  CF[Cloudflare DNS/WAF/CDN] --> NX[Nginx Reverse Proxy]

  NX --> FE1[Merchant A Frontend]
  NX --> BE1[Merchant A Backend]
  BE1 --> DB1[(Merchant A PostgreSQL)]
  BE1 --> ST1[(Merchant A Storage Prefix)]
  BE1 --> R[(Redis/BullMQ)]

  NX --> FE2[Merchant B Frontend]
  NX --> BE2[Merchant B Backend]
  BE2 --> DB2[(Merchant B PostgreSQL)]
  BE2 --> ST2[(Merchant B Storage Prefix)]
  BE2 --> R

  OPS[Platform Admin] --> CTRL[(Platform Control DB)]
  OPS --> PROV[Provisioning Worker]
  PROV --> DB1
  PROV --> DB2
  PROV --> NX
  PROV --> CF
```

## Core Tech Stack

| Layer | Choice |
|---|---|
| Frontend | Next.js, React, Tailwind |
| Backend | Node.js, NestJS, REST API |
| Database | PostgreSQL |
| ORM | Prisma |
| Queue | Redis + BullMQ |
| Reverse Proxy | Nginx |
| DNS/CDN/WAF | Cloudflare |
| Storage | Cloudflare R2 or DigitalOcean Spaces |
| CI/CD | GitHub Actions |
| Runtime | Docker |
| Observability | Prometheus, Grafana, Loki |

## Database Strategy

Use two database layers:

### Platform Control Database

Stores operational and SaaS metadata:

- Merchants
- Deployment status
- Domains
- Billing status
- Database connection references
- Storage namespace references
- Backup metadata
- Provisioning status

### Merchant Tenant Database

Each merchant has a separate PostgreSQL database containing only that merchant's ecommerce data:

- Products
- Categories
- Brands
- Inventory
- Customers
- Carts
- Orders
- Payments
- Coupons
- Shipping
- Courier shipments
- Reviews
- Notifications
- Audit logs
- Analytics events

## Tenant Isolation Decision

| Model | Pros | Cons | Recommendation |
|---|---|---|---|
| Database per tenant | Strong isolation, easy restore, premium positioning | More ops, more connections, more backups | Best initial model |
| Schema per tenant | Fewer DBs, moderate isolation | Migration complexity, noisy neighbors | Consider at 500+ merchants |
| Shared DB with tenant_id | Cheapest, simple global analytics | Weak isolation, harder restore | Use later for low-price SaaS tier |

Recommendation:

- 100 merchants: separate DB per tenant.
- 500 merchants: separate DB still viable with automation, PgBouncer, managed backups, and tenant grouping.
- 1000 merchants: hybrid model, with premium tenants isolated and low-revenue tenants on shared infrastructure.

## Core Merchant Database Tables

Primary tenant tables:

1. users
2. roles
3. permissions
4. role_permissions
5. user_roles
6. categories
7. brands
8. products
9. product_variants
10. warehouses
11. inventory
12. customers
13. customer_addresses
14. carts
15. cart_items
16. orders
17. order_items
18. payments
19. refunds
20. coupons
21. discounts
22. shipping_zones
23. shipping_methods
24. courier_shipments
25. blog_posts
26. reviews
27. wishlists
28. notifications
29. audit_logs
30. analytics_events
31. abandoned_cart_tracking

## Database Design Rules

Use UUID primary keys:

```sql
id uuid PRIMARY KEY DEFAULT gen_random_uuid()
```

Use timestamps on operational tables:

```sql
created_at timestamptz NOT NULL DEFAULT now(),
updated_at timestamptz NOT NULL DEFAULT now(),
deleted_at timestamptz NULL
```

Soft delete strategy:

```sql
WHERE deleted_at IS NULL
```

Use partial unique indexes for soft-deletable unique fields:

```sql
CREATE UNIQUE INDEX uniq_products_slug_active
ON products(slug)
WHERE deleted_at IS NULL;
```

Use order snapshots for historical correctness:

- Store customer snapshot on orders.
- Store address snapshot on orders.
- Store product name, variant title, SKU, and price on order items.
- Do not depend on live product/customer records for invoice history.

## ERD Summary

```mermaid
erDiagram
  PRODUCTS ||--o{ PRODUCT_VARIANTS : has
  PRODUCTS ||--o{ REVIEWS : receives
  CATEGORIES ||--o{ PRODUCTS : contains
  BRANDS ||--o{ PRODUCTS : owns
  PRODUCT_VARIANTS ||--o{ INVENTORY : stocked
  WAREHOUSES ||--o{ INVENTORY : holds
  CUSTOMERS ||--o{ CUSTOMER_ADDRESSES : has
  CUSTOMERS ||--o{ CARTS : owns
  CARTS ||--o{ CART_ITEMS : contains
  CUSTOMERS ||--o{ ORDERS : places
  ORDERS ||--o{ ORDER_ITEMS : contains
  ORDERS ||--o{ PAYMENTS : paid_by
  PAYMENTS ||--o{ REFUNDS : refunded_by
  ORDERS ||--o{ COURIER_SHIPMENTS : shipped_by
```

## High-Volume Table Optimization

Partition when tenant traffic justifies it:

- `analytics_events`: monthly partitions
- `audit_logs`: monthly partitions
- `notifications`: monthly partitions
- `orders`: optional monthly partitions for high-volume tenants

Important indexes:

- `orders(status, created_at)`
- `orders(payment_status, created_at)`
- `payments(provider, transaction_id)`
- `payments(status, created_at)`
- `analytics_events(event_name, created_at)`
- `analytics_events(session_id, created_at)`
- `courier_shipments(order_id, status)`

Use cursor pagination for admin lists. Avoid offset pagination on large order, customer, and analytics tables.

## Tenant Provisioning Flow

```mermaid
sequenceDiagram
  participant Admin
  participant ControlAPI
  participant Worker
  participant Postgres
  participant Registry
  participant Nginx
  participant Cloudflare

  Admin->>ControlAPI: Create merchant
  ControlAPI->>Worker: Enqueue provision_merchant
  Worker->>Postgres: Create database and user
  Worker->>Postgres: Run migrations
  Worker->>Postgres: Seed roles/settings/theme/admin
  Worker->>Registry: Select frontend/backend image
  Worker->>Nginx: Generate route config
  Worker->>Cloudflare: Create DNS record
  Worker->>Nginx: Reload and issue SSL
  Worker->>ControlAPI: Mark merchant active
```

Provisioning should create:

- Tenant database
- Tenant database user
- Tenant storage prefix
- Backend environment secrets
- Frontend environment config
- Default roles and permissions
- Initial merchant admin account
- Default warehouse
- Default shipping zones
- Theme settings
- Domain routing
- SSL certificate

## Migration Strategy

Use one migration source for all merchant databases.

Recommended process:

1. Build backend image.
2. Run migrations against target tenant DB.
3. Apply PostgreSQL-specific post-migration indexes and constraints.
4. Run smoke checks.
5. Deploy new backend image.
6. Switch traffic after health check.

Rollback:

- Prefer application image rollback.
- Prefer forward-fix migrations for database issues.
- Avoid destructive migrations in the same release as code changes.
- For risky changes, use expand-migrate-contract:
  - Add new column/table.
  - Backfill.
  - Deploy code using new structure.
  - Later remove old structure.

## Backup And Restore

Backup strategy:

- Daily logical backup per tenant.
- Weekly full backup.
- WAL/PITR for premium merchants if using managed PostgreSQL.
- Encrypted backup storage.
- Backup metadata stored in platform control DB.

Storage path:

```text
backups/{merchant_slug}/db/YYYY/MM/DD/
backups/{merchant_slug}/storage/YYYY/MM/DD/
```

Restore strategy:

1. Restore into a new database.
2. Validate schema version.
3. Validate row counts and checksum.
4. Run smoke tests.
5. Switch tenant backend config to restored DB.
6. Keep old DB temporarily for rollback.

Never restore directly over production unless it is a controlled emergency.

## Connection Pooling

Use PgBouncer once merchant count grows.

Rules:

- Keep NestJS pool small per merchant backend.
- Use transaction pooling where compatible.
- Track total Postgres connections per server.
- Avoid one large unbounded pool per merchant.

Recommended default:

```text
5-10 backend DB connections per active merchant backend
PgBouncer in front of PostgreSQL
Dedicated pool tuning for high-volume tenants
```

## REST API Areas

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/admin/login`, `POST /auth/refresh`, `POST /auth/logout` |
| Products | `GET /products`, `GET /products/:slug`, `POST /admin/products`, `PATCH /admin/products/:id` |
| Categories | `GET /categories`, `POST /admin/categories` |
| Inventory | `GET /admin/inventory`, `PATCH /admin/inventory` |
| Cart | `POST /cart`, `GET /cart/:id`, `POST /cart/:id/items` |
| Checkout | `POST /checkout` |
| Orders | `GET /admin/orders`, `GET /admin/orders/:id`, `PATCH /admin/orders/:id/status` |
| Payments | `POST /payments/initiate`, `POST /webhooks/payments/:provider` |
| Coupons | `GET /admin/coupons`, `POST /admin/coupons`, `PATCH /admin/coupons/:id` |
| Shipping | `GET /shipping/methods`, `POST /admin/orders/:id/book-courier` |
| Analytics | `POST /analytics/events`, `GET /admin/analytics/summary` |

## Authentication And RBAC

Use:

- Admin JWT access token
- Rotating refresh token
- Hashed refresh token storage
- Granular permissions
- Guards on admin routes

Permission examples:

```text
products.read
products.write
inventory.read
inventory.write
orders.read
orders.write
orders.refund
coupons.read
coupons.write
analytics.read
settings.write
users.manage
```

## Order Lifecycle

```mermaid
sequenceDiagram
  participant C as Customer
  participant API
  participant DB
  participant Pay as Payment Gateway
  participant Q as BullMQ
  participant Courier
  participant SMS

  C->>API: Add to cart
  API->>DB: Upsert cart items
  C->>API: Checkout
  API->>DB: Reserve inventory transaction
  API->>DB: Create order and order items
  alt Online payment
    API->>Pay: Initiate payment
    Pay->>API: Webhook success/fail
    API->>DB: Update payment/order
  else COD
    API->>DB: payment_status=cod_pending
  end
  API->>Q: Invoice, SMS, courier jobs
  Q->>Courier: Book shipment
  Q->>SMS: Send confirmation
```

Inventory reservation:

- Lock inventory row.
- Check available quantity.
- Increment reserved quantity.
- Create order.
- Release reservation on cancellation or payment expiry.
- Decrement stock on fulfillment.

## Background Jobs

| Job | Purpose |
|---|---|
| `abandoned_cart_reminder` | Send cart recovery SMS/notification |
| `payment_reconciliation` | Verify payment webhook/payment status |
| `invoice_generation` | Generate PDF invoice |
| `courier_sync` | Sync shipment status |
| `sms_send` | Send transactional SMS |
| `low_stock_alert` | Notify merchant about low stock |
| `daily_analytics_aggregation` | Build dashboard aggregates |

Retry strategy:

- Exponential backoff for payment, courier, SMS.
- Limited retries for invoice generation.
- Dead letter queue for failed jobs.
- Store tenant ID/database name, job payload, correlation ID, and error stack.

## File Storage Design

Use one bucket with merchant prefixes, or separate buckets for premium tenants.

Folder strategy:

```text
merchants/{merchant_slug}/logos/
merchants/{merchant_slug}/products/{product_id}/{variant_id}/
merchants/{merchant_slug}/blog/{post_id}/
merchants/{merchant_slug}/invoices/YYYY/MM/
merchants/{merchant_slug}/downloads/{file_id}/
```

Naming convention:

```text
{uuid}-{width}x{height}.{ext}
invoice-{order_no}.pdf
```

Rules:

- Product/blog/logo images can be public behind CDN.
- Invoices and downloads use signed URLs.
- Store original image plus optimized WebP/AVIF variants.
- Back up critical generated files and object metadata.

## DevOps Architecture

Container layout per merchant:

```text
frontend-{merchant}
backend-{merchant}
worker-{merchant}
shared redis or tenant-cluster redis
merchant database
nginx reverse proxy
prometheus/loki/promtail exporters
```

Nginx routes by domain:

```nginx
server {
  server_name shop.example.com;

  location /api/ {
    proxy_pass http://backend-merchant-a:3000/;
  }

  location / {
    proxy_pass http://frontend-merchant-a:3000;
  }
}
```

Deployment strategy:

- Build immutable images.
- Tag by Git SHA.
- Deploy frontend/backend/worker.
- Run health checks.
- Switch Nginx upstream.
- Keep previous image available for rollback.

## CI/CD Flow

```mermaid
flowchart LR
  DEV[Push to GitHub] --> CI[GitHub Actions]
  CI --> TEST[Lint Typecheck Build]
  TEST --> IMG[Build Docker Images]
  IMG --> REG[Push Registry]
  REG --> DEPLOY[Deploy Runner]
  DEPLOY --> MIGRATE[Run Tenant Migrations]
  MIGRATE --> HEALTH[Health Check]
  HEALTH --> SWITCH[Switch Traffic]
```

## Security Design

Core controls:

- Cloudflare WAF and rate limiting
- Nginx body/request limits
- Helmet headers
- JWT access tokens
- Refresh token rotation
- RBAC for admin APIs
- Tenant-specific database credentials
- Encrypted backups
- Secret manager for gateway/courier/SMS credentials
- Payment webhook signature verification
- Idempotency keys for payment and courier actions
- Audit logs for admin actions

Never trust frontend payment status. Payment success must come from verified gateway webhook or server-side reconciliation.

## Observability

```mermaid
flowchart LR
  Apps[Backends Workers Nginx] --> Promtail
  Promtail --> Loki
  Apps --> Prometheus
  Prometheus --> Grafana
  Loki --> Grafana
  Grafana --> Alerts[Email/SMS/Slack]
```

Monitor:

- API latency
- HTTP 5xx rate
- Checkout failure rate
- Payment success rate
- Courier booking failure rate
- Redis queue depth
- Failed jobs
- Postgres connections
- Slow queries
- Disk usage
- Container restarts

Business dashboards:

- GMV
- Orders per day
- Conversion rate
- COD ratio
- Payment provider split
- Refund rate
- Abandoned cart recovery
- Top products
- Low stock items
- Merchant uptime

## Scaling Roadmap

| Stage | Architecture |
|---|---|
| 10 merchants | Docker Compose, one app server, one Postgres server with separate DBs, shared Redis |
| 100 merchants | Multiple app servers, managed Postgres, PgBouncer, automated provisioning, centralized logs |
| 500 merchants | Tenant grouping by cluster, premium isolated tenants, shared payment/SMS/courier services |
| 1000 merchants | Kubernetes, hybrid tenancy, event-driven workflows, stronger platform control plane |

Move to Kubernetes when container count, deployment orchestration, health checks, and rolling updates become operationally painful.

Move to shared services when payment, courier, SMS, notification, and analytics logic should scale independently from tenant backends.

Move to hybrid SaaS when small merchants no longer justify fully isolated infrastructure costs.

## Final Engineering Recommendation

Start with:

- Separate database per merchant
- Separate frontend/backend/worker per merchant
- Shared codebase
- Automated tenant provisioning
- Cloudflare + Nginx routing
- Redis + BullMQ background jobs
- PostgreSQL backups per tenant
- Strong payment webhook idempotency
- PgBouncer before connection count becomes painful

The highest-priority engineering investments are:

- Migration automation
- Backup and restore drills
- Inventory reservation correctness
- Payment webhook verification
- Tenant provisioning worker
- Centralized logs and alerts
- Deployment rollback discipline
