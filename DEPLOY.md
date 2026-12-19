# CloudPanel deployment

This application is a Node.js Next.js app with MySQL, Redis, and a private file directory.

## Requirements

- Node.js 20 or later
- MySQL 8
- Redis
- A writable private directory outside the public web root

## Environment

Copy `.env.example` to `.env` and set:

- `DATABASE_URL`
- `REDIS_URL`
- `APP_URL`
- `SESSION_SECRET`
- `SETTINGS_ENCRYPTION_KEY`
- `SUPERADMIN_EMAIL`
- `SUPERADMIN_PASSWORD`
- `LOCAL_STORAGE_ROOT`

Provider secrets for Razorpay, Resend, SMS, WhatsApp, and Cloudflare R2 are stored from Super Admin settings after first login. Environment bootstrap is limited to database, Redis, session, and encryption keys.

## Install

```bash
npm install
npx prisma db push
npm run db:seed
npm run build
```

## Processes

Run the web app:

```bash
npm start
```

Run the notification worker:

```bash
npm run worker
```

Use CloudPanel process management, or systemd units, so both `npm start` and `npm run worker` restart after a reboot. Point the CloudPanel reverse proxy to the Next.js port and enable HTTPS. Keep `storage/private` or the configured local root outside the public web root and readable only by the application user.

Razorpay webhooks must reach `https://your-domain/api/v1/payments/webhook`. Super Admin settings also display this URL after login.

## Payments and files

- Checkout creates a Razorpay order when keys are saved in settings.
- Webhooks must be sent to `/api/v1/payments/webhook`.
- Uploaded files stay on local disk until a staff member approves them. Approved files are compressed, copied to Cloudflare R2, then removed locally. If R2 is not configured, the local file is kept and marked pending.

## Backups

Schedule a daily MySQL dump from CloudPanel and retain the private storage directory until R2 copies are confirmed.

## First login

Sign in with the seeded Super Admin email and password, then change the password and enable MFA.
