# CloudPanel deployment

This application is a Node.js Next.js app with MySQL and a private file directory.

## Requirements

- Node.js 20 or later
- MySQL 8
- A writable private directory outside the public web root

## Environment

Copy `.env.example` to `.env` and set:

- `DATABASE_URL`
- `APP_URL`
- `SESSION_SECRET`
- `SETTINGS_ENCRYPTION_KEY`
- `SUPERADMIN_EMAIL`
- `SUPERADMIN_PASSWORD`
- `LOCAL_STORAGE_ROOT`

Provider secrets for Razorpay, Resend, SMS, WhatsApp, and Cloudflare R2 are stored from Super Admin settings after first login.

## Install

```bash
npm ci --include=dev
npx prisma db push
npm run db:seed  # New databases only
npm run build
```

## Processes

Run the web app:

```bash
npm start
```

Keep only the web process running under a process manager. Disable any previous persistent notification worker before upgrading. Back up the database and run `npx prisma db push` before starting the updated app. Existing queued email rows will be picked up on the next scheduled run.

## CloudPanel cron jobs

Add both jobs under the site user. Replace `/path/to/app` with the project directory and ensure Node and npm are on the cron PATH. The commands use `tsx` from the installed development dependencies. Use the same environment as the web app.

```cron
* * * * * cd /path/to/app && flock -n .next/email.lock npm run worker
*/5 * * * * cd /path/to/app && flock -n .next/maintenance.lock npm run maintenance
```

The first job processes up to 100 queued emails per run. A five-minute lease allows recovery if a worker stops mid-send. Review FAILED and SKIPPED rows in Notification for provider or configuration issues. The second job retries pending R2 uploads, escalates overdue stages and deletes expired rate limits. Both commands exit after one pass. Keep cron logs for troubleshooting.

## Web and payments

Point the CloudPanel reverse proxy to the Next.js port and enable HTTPS. Keep `storage/private` or the configured local root outside the public web root and readable only by the application user.

In Super Admin → Settings → Payment Gateway, select Test or Live and enter the matching Razorpay Key ID, Key Secret and separate Webhook Secret. Save changes, then use Test connection to check the API keys. The test creates a ₹1 order without collecting payment. Verify webhook delivery separately. Keep SETTINGS_ENCRYPTION_KEY stable across deployments so the app can decrypt saved secrets.

Razorpay webhooks must reach `https://your-domain/api/v1/payments/webhook`. Super Admin settings also display this URL after login.

## Payments and files

- Checkout creates a Razorpay order when keys are saved in settings.
- Webhooks must be sent to `/api/v1/payments/webhook`.
- Uploaded files stay on local disk until a staff member approves them. Approved files are compressed, copied to Cloudflare R2, then removed locally. If R2 is not configured, the local file is kept and marked pending.

## Backups

Schedule a daily MySQL dump from CloudPanel and retain the private storage directory until R2 copies are confirmed.

## First login

Sign in with the seeded Super Admin email and password, then change the password and enable MFA.

## Dashboard WhatsApp chat

Apply the Prisma schema through the normal deployment process. For an existing MySQL database missing only the two chat tables, `prisma/dashboard-chat.sql` creates them once. Regenerate the Prisma client and restart the app and notification worker.

1. Configure an Aarambh Reach token with `messages:read`, `messages:send` and `conversations:read`. The encrypted token in Admin → Settings → WhatsApp takes priority over the server environment variable `WHATSAPP_API_TOKEN`.
2. From a dedicated staff phone, send a message to the connected WhatsApp business number. Use a private staff conversation. The application forwards dashboard messages to this recipient.
3. Enter the staff number with country code, digits only. Enable dashboard WhatsApp chat, save, then select **Test connection**. The test looks up the exact number in up to 500 recent conversations and checks read access. Repeat after changing credentials or the recipient.
4. Send a test from a customer dashboard. Staff should begin each text reply with the supplied code and a space, for example `#AB12CD3456 Your order is ready.` Always check the code against the original message. Unmarked messages are ignored.

Keep the notification worker scheduled even when dashboards are closed. Open chat panels refresh every ten seconds. Each sync checks the latest 50 team messages, so longer outages or bursts exceeding 50 messages between checks can miss replies. The panel shows the latest 100 stored messages. The connection test does not verify outbound delivery.
