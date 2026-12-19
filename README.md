# AarambhGrow Direct Services Platform

Direct online store and fulfilment system for AarambhGrow Advisory Pvt. Ltd.

## Local setup

1. Create the MySQL database and set `.env`.
2. Start Redis on `127.0.0.1:6379`.
3. Run `npx prisma db push`.
4. Run `npm run db:seed`.
5. Run `npm run dev` and `npm run worker`.

Seeded Super Admin:

- Email: `admin@aarambhgrow.in`
- Password: value of `SUPERADMIN_PASSWORD`

Services and packages stay unpublished until sale price and final package price are saved.

See `DEPLOY.md` for CloudPanel hosting.
