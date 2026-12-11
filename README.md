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
