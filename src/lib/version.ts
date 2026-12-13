/**
 * App version shown in the UI, so "is this tab the new deploy yet?" has an answer at a
 * glance. deploy.yml builds with RELEASE = the tag being deployed (vite.config.ts injects
 * it); every other build (dev server, CI on a branch, local preview) reads as "dev".
 */
const RELEASE_TAG = /^v\d+\.\d+(\.\d+)?$/;

export function formatVersion(raw: string | undefined): string {
  return raw && RELEASE_TAG.test(raw) ? raw : 'dev';
}

export const APP_VERSION = formatVersion(import.meta.env.VITE_APP_VERSION);

/** Short commit this build came from; "local" outside a git checkout (dev, some tests). */
export const APP_BUILD: string = import.meta.env.VITE_APP_BUILD || 'local';
