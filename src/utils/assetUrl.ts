/**
 * Resolves a root-relative public asset (for example the service images stored
 * as "/src/assets/images/...") against Vite's configured base path.
 *
 * This keeps images working both at "/" (local/Vercel) and under a sub-path
 * such as GitHub Pages' "/sahulatfrontend/".
 */
export function assetUrl(path: string): string {
  if (!path || !path.startsWith('/')) {
    return path;
  }

  const base = import.meta.env.BASE_URL.replace(/\/+$/, '');
  return `${base}${path}`;
}
