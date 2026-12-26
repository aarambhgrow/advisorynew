# AarambhGrow Direct Services Platform

Direct online store and fulfilment system for AarambhGrow Advisory Pvt. Ltd.

## Local setup

1. Create the MySQL database and set `.env`.
2. Run `npm ci` and `npm run db:push`.
3. Run `npm run db:seed` on a new database.
4. Run `npm run dev`.
5. Run `npm run worker` to process queued emails and `npm run maintenance` for file retries, escalations and expired rate limits. Both commands exit after one pass. See `DEPLOY.md` to schedule them.

Seeded Super Admin:

- Email: `admin@aarambhgrow.in`
- Password: value of `SUPERADMIN_PASSWORD`

Services and packages stay unpublished until sale price and final package price are saved.

See `DEPLOY.md` for CloudPanel hosting.
