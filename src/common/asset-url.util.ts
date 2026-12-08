export function getAppBaseUrl(): string {
  const raw =
    process.env.APP_URL?.trim() ||
    process.env.RENDER_EXTERNAL_URL?.trim() ||
    `http://localhost:${process.env.PORT ?? 8080}`;
  return raw.replace(/\/+$/, '');
}

export function resolveAssetUrl(path: string): string {
  if (!path) {
    return path;
  }
  if (/^https?:\/\//i.test(path)) {
    return path;
  }
  if (path.startsWith('/uploads/')) {
    return `${getAppBaseUrl()}${path}`;
  }
  return path;
}
