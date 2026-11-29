/**
 * File-type facts the UI needs WITHOUT loading any reader (the readers and their
 * libraries live only in the import worker).
 */
export const ACCEPTED_EXTENSIONS = ['.csv', '.tsv', '.xlsx', '.docx', '.txt', '.md', '.json'];

export const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'];

export const extensionOf = (name: string) =>
  (/\.([a-z0-9]+)$/i.exec(name)?.[1] ?? '').toLowerCase();
