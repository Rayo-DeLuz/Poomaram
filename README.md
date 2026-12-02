# 🏠 Poomarathingal Task Manager

A web app for shared households to manage chores, track accountability, and split expenses fairly.

## Features
- **Accounts and roles:** secure login with admin and user roles
- **Chore management:** create tasks, assign them randomly, and complete them with notes and a photo as proof
- **Waste-bin tracker:** record who dumped the waste and when
- **Expense splitting:** create groups, split bills equally or by custom amounts, view balances, and record settlements
- **Activity feed and Telegram alerts:** every action is logged and sent to a Telegram group

## Tech Stack
- **Frontend:** HTML, CSS, vanilla JavaScript
- **Backend:** Node.js, Express, MySQL
- **Notifications:** a Telegram notifier microservice
- **Deployment:** nginx reverse proxy, MySQL in Docker, systemd services

# Roommates — Cloneable Deployment

This repository is the reproducible deployment version of the Roommates application. It combines the application source with the database schema captured from the working Amazon Linux 2023 deployment and the deployment changes made during setup.

## Architecture

```text
Internet
   |
   v
Nginx :80
   |-- static frontend
   |-- /api/* -> Node.js/PM2 :3000
   `-- /uploads/* -> Node.js/PM2 :3000
                         |
                         +--> MySQL 8 Docker :3306 (localhost only)
                         `--> Telegram notifier Docker :3001 (localhost only)
```

## Repository layout

- `frontend/` — static HTML/CSS/JS/images
- `backend/` — Express application
- `telegram-notifier/` — Telegram notification microservice
- `database/schema.sql` — schema-only dump from the working `taskdb`
- `nginx/roommates.conf` — reverse-proxy/static configuration
- `deploy/deploy.sh` — one-command Amazon Linux 2023 deployment

## Fresh Amazon Linux 2023 deployment

Clone the repository:

```bash
git clone https://github.com/YOUR_USERNAME/roommates.git
cd roommates
sudo ./deploy/deploy.sh
```

The script prompts for:

1. MySQL root password
2. Session secret
3. Telegram bot token
4. Telegram chat ID

Secrets are written only to protected `.env` files and are ignored by Git.

## Manual verification

```bash
docker ps
pm2 status
sudo systemctl status nginx --no-pager
curl http://127.0.0.1:3001/health
curl -I http://127.0.0.1
```

## Important security rules

- Never commit `.env` files.
- Never commit Telegram bot tokens.
- Never commit production passwords or session secrets.
- Keep ports 3000, 3001 and 3306 private.
- Recommended AWS Security Group: 22 from an administrator IP, 80 public, 443 public.

## Database

`database/schema.sql` contains the table definitions only. It does not contain the current production rows/users/expenses/tasks.

The schema includes the application's tables such as `users`, `roommates`, `tasks`, `assignments`, `activities`, expense tables, `settlements`, and `waste_bin_entries`.

To create a data backup from a running server:

```bash
docker exec roommates-mysql mysqldump -u root -p taskdb > taskdb-backup.sql
```

Do not commit that backup to GitHub.

## Existing-server deployment

The deployment script is intended for a fresh Amazon Linux 2023 server. If you are deploying over an existing installation, back up the database first and review existing Docker/PM2/Nginx configuration before running it.

## HTTPS

After DNS points to the server, add TLS using Certbot/Let's Encrypt and change the Nginx configuration to redirect HTTP to HTTPS. The backend session cookie can then be configured with `secure: true`.

## Vercel deployment (Hobby/free-tier starting point)

This branch adds a Vercel deployment path while retaining the existing Amazon Linux deployment files. Deploy the vercel-deployment branch as a separate Vercel project first; do not merge it into main until the preview has been tested.

### Architecture

- Static HTML/CSS/JavaScript is served from frontend/.
- api/[...path].js forwards API requests to the Express application.
- A hosted MySQL-compatible database stores application data and persistent login sessions.
- Vercel Blob stores uploaded profile, roommate, completion and receipt images. The configured store must be Public because the current app displays image URLs directly.
- Telegram notifications are sent directly to the Telegram Bot API. Telegram is optional.

### Required setup

1. Create a hosted MySQL-compatible database (the existing SQL uses MySQL syntax). Import database/schema.sql into a new, empty database. The schema contains structure only; it does not contain existing users or application records.
2. Create a Public Vercel Blob store in the same Vercel project.
3. In Vercel, import Rayo-DeLuz/Poomaram and select the vercel-deployment branch. Keep the project root directory set to the repository root.
4. Add these Environment Variables for Preview and Production as appropriate:
   - DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME
   - DB_SSL=true if required by the database provider
   - SESSION_SECRET — a long random secret
   - BLOB_READ_WRITE_TOKEN — normally added when the Blob store is connected
   - BOOTSTRAP_ADMIN_SECRET — a separate, temporary high-entropy secret
   - Optional: TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID
   - Keep PUBLIC_REGISTRATION_ENABLED=false (or unset).
5. Deploy. Open /setup.html, enter the temporary bootstrap secret and create the first administrator. The endpoint refuses to create an administrator if any user already exists. Then remove BOOTSTRAP_ADMIN_SECRET from Vercel and redeploy.
6. Sign in at /login.html. Add additional users through the app's admin functions; public registration remains disabled.

### Important deployment constraints

- Uploads are limited to 3.5 MB per image in this initial implementation because Vercel Functions have request-body limits. Resize large phone photos before uploading.
- Images are public to anyone who has their Blob URL. Do not upload private or sensitive documents.
- The MySQL session store creates a user_sessions table automatically. Keep it in the same database and do not delete it while users are signed in.
- Use a database provider that allows inbound connections from Vercel and supports MySQL/TLS. Configure network access controls according to its documentation.
- Vercel Hobby and storage free allowances have usage limits; check current Vercel pricing and usage pages before relying on it for sustained traffic.
- The Vercel deployment does not use the old local uploads/ folder or the Telegram notifier microservice.
- Existing local-upload filenames in old database rows are not migrated by this change. New uploads are saved as Blob URLs.
- The database schema is not automatically imported by Vercel. Import it manually before the first deployment test.

### Local development

The backend remains runnable with node backend/server.js. Install root dependencies with npm install, configure environment variables, and ensure the database is reachable. For local image uploads, configure a Blob store as well.
