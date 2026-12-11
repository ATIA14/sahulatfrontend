<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/1495c5dc-32ae-4a08-a802-073c91b3f27f

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Copy `.env.example` to `.env` and fill in the values you need
   (`GEMINI_API_KEY`, `JWT_SECRET`, etc.)
3. Run the app:
   `npm run dev`

## Deploy Frontend (GitHub Pages)

Pushing to `main` automatically builds and deploys the frontend via
`.github/workflows/deploy-pages.yml`:

- Live URL: https://atia14.github.io/sahulatfrontend/

GitHub Pages only serves static files, so the backend must be hosted
separately. To connect the deployed frontend to it:

1. In the GitHub repo, open **Settings -> Secrets and variables -> Actions ->
   Variables** and add `VITE_API_URL`, e.g.
   `https://your-backend.example.com`.
2. On the backend host, set `APP_URL=https://atia14.github.io` so CORS allows
   the Pages origin.
3. Re-run the **Deploy frontend to GitHub Pages** workflow (or push a commit).

`VITE_API_URL` can be either the backend origin or a full API base ending in
`/api`; `/api` is appended automatically when needed. For local development,
leave it empty to use the relative `/api` path.

## Deploy Backend (Render or Railway)

The backend is an Express + SQLite server. `render.yaml`, `railway.json`, and
`Dockerfile` are included so it can be deployed without extra build setup.

Required environment variables:

| Variable | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `PORT` | Platform-provided (falls back to `3001`) |
| `APP_URL` | `https://atia14.github.io` (frontend origin for CORS) |
| `JWT_SECRET` | Long random secret |
| `ADMIN_INVITE_CODE` | Code needed to register an admin |

### Render (Blueprint)

1. Render Dashboard -> **New -> Blueprint** -> select this GitHub repo.
2. It reads `render.yaml`, creates the `sahulat-api` web service, and asks for
   `ADMIN_INVITE_CODE`.
3. Deploy, then copy the service URL (e.g.
   `https://sahulat-api.onrender.com`) into the GitHub Actions variable
   `VITE_API_URL` and re-run the frontend workflow.
4. Health check: `https://<service-url>/api/health`.
5. Optional demo users: open the Render **Shell** and run
   `SEED_PASSWORD=<password> npm run seed`.

> Render's free plan has an ephemeral filesystem, so SQLite data and uploaded
> documents reset on redeploy/restart. For persistence, upgrade to a paid
> instance and mount a disk at `/opt/render/project/src/backend` (covers
> `data/` and `uploads/`).

### Railway

1. Railway -> **New Project -> Deploy from GitHub repo**.
2. It reads `railway.json`, then add the environment variables from the table
   above under **Variables**.
3. Generate a public domain, then set that URL as `VITE_API_URL` in GitHub and
   re-run the frontend workflow.
4. For persistence, attach a volume at `/app/backend` (covers `data/` and
   `uploads/`).

### Troubleshooting: platform asks for Yarn

This project uses **npm** only (`package-lock.json`, `packageManager: npm`).
If a host says it is looking for Yarn, its install/build settings are still
pointing at the wrong package manager. Set them manually:

| Setting | Value |
| --- | --- |
| Root Directory | repository root (leave empty / `/`) |
| Install Command | `npm ci --include=dev` |
| Build Command | `npm run build` |
| Start Command | `npm start` |
| Output Directory (static hosts) | `dist` |

- **Render:** Settings -> Build & Deploy, then save and redeploy. Using the
  Blueprint (`render.yaml`) applies these automatically.
- **Railway:** Settings -> Build, or delete and redeploy the service so
  `railway.json` is picked up.
- **Vercel:** Settings -> Build & Development Settings, then redeploy.

`bun.lock` was removed so hosts do not auto-detect Bun/Yarn instead of npm.

### Docker

```bash
docker build -t sahulat-api .
docker run -p 3001:3001 \
  -e APP_URL=https://atia14.github.io \
  -e JWT_SECRET=change-me \
  -e ADMIN_INVITE_CODE=sahulat123 \
  -e NODE_ENV=production \
  -v sahulat-data:/app/backend \
  sahulat-api
```
