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
- **Backend:** Node.js, Express, Supabase PostgreSQL and Supabase Auth
- **Storage and authentication:** Supabase Storage and Supabase Auth
- **Notifications:** Telegram Bot API (optional)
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

- Static HTML/CSS/JavaScript is served from `frontend/`.
- `api/[...path].js` forwards API requests to the Express application.
- Supabase PostgreSQL stores application data.
- Supabase Auth handles email/password authentication. The app accepts either username or email at login; the backend resolves usernames to the account email before signing in.
- Supabase Storage stores profile, roommate, completion and receipt images in the public `poomaram-uploads` bucket.
- The Express backend uses the Supabase service-role key only on the server. Browser code must never receive this key.
- Telegram notifications are sent directly to the Telegram Bot API. Telegram is optional.

### Required setup

1. Create a Supabase project.
2. Open Supabase **SQL Editor**, create a new query, paste the full contents of `supabase/migrations/20261202000000_initial_schema.sql`, and run it. This creates the app's PostgreSQL tables, enables row-level security, and creates the public image bucket.
3. In Supabase **Project Settings → API**, copy the Project URL, anon/publishable key, and service-role/secret key.
4. In Supabase **Connect**, copy the PostgreSQL **Session Pooler** connection string. Use the session pooler host and port shown for your project; replace its password placeholder with your database password. Do not use a direct connection if your Vercel deployment cannot reach it.
5. In Vercel, import `Rayo-DeLuz/Poomaram` and select the `vercel-deployment` branch. Keep the project root directory set to the repository root.
6. Add these Environment Variables for Preview and Production:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` — secret; server-side only
   - `SUPABASE_DB_URL` — Session Pooler connection string
   - `SUPABASE_DB_SSL=true`
   - `BOOTSTRAP_ADMIN_SECRET` — temporary, high-entropy setup secret
   - `SUPABASE_STORAGE_BUCKET=poomaram-uploads`
   - Optional: `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID`
   - Keep `PUBLIC_REGISTRATION_ENABLED=false` for a private household app. To create additional roommate accounts, temporarily set it to `true`, redeploy, use the Register tab, then set it back to `false` and redeploy. While enabled, anyone who can reach the site can register.
7. Deploy. Open `/setup.html`, enter the temporary bootstrap secret, and create the first administrator. The endpoint refuses to create an administrator if a user already exists.
8. After the administrator is created, remove `BOOTSTRAP_ADMIN_SECRET` from Vercel Environment Variables and redeploy. Sign in at `/login.html`.

### Important deployment constraints

- This branch creates a **new Supabase schema**. It does not automatically copy existing MySQL users, tasks, assignments, expenses or history. Existing records need a separate export/import and account-linking migration before switching production traffic.
- Existing passwords are not copied into Supabase Auth. Create fresh Supabase Auth accounts or use a controlled account migration; never copy password hashes into browser code.
- Image uploads are limited to 3 MB per file in this deployment. Images are publicly readable because the app renders public image URLs. Do not upload private or sensitive documents.
- Keep `SUPABASE_SERVICE_ROLE_KEY` and `SUPABASE_DB_URL` secret. Never put either in frontend JavaScript or a public repository.
- The app's API accesses PostgreSQL using the server-side service role. RLS is enabled on application tables so the public anon key cannot read them directly.
- Vercel and Supabase free tiers have usage and inactivity limits. Review current plan limits before relying on the app for sustained use.
- The Vercel deployment does not use the old local `uploads/` folder, MySQL server, MySQL session store, Vercel Blob, or the Telegram notifier microservice.
- Run the SQL migration before the first deployment test; Vercel does not import it automatically.

### Local development

The backend remains runnable with node backend/server.js. Install root dependencies with npm install, configure environment variables, and ensure the database is reachable. For local image uploads, configure a Blob store as well.
