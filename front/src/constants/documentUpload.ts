export const MAX_TEXT_UPLOAD_BYTES = 1024 * 1024;
export const MAX_TEXT_UPLOAD_LABEL = '1 MiB';
export const TEXT_UPLOAD_ACCEPT = '.txt';

const ALLOWED_CONTENT_TYPES = new Set([
  'text/plain',
  'application/octet-stream',
]);

export const isSafeTextUploadFilename = (filename: string): boolean => {
  const percentDecodedFilename = filename.replace(
    /(?:%[0-9a-f]{2})+/gi,
    (encoded) => {
      try {
        return decodeURIComponent(encoded);
      } catch {
        return '\u0000';
      }
    },
  );

  const hasControlCharacter = (candidate: string) =>
    [...candidate].some((character) => {
      const codePoint = character.codePointAt(0) ?? 0;
      return codePoint <= 0x1f || (codePoint >= 0x7f && codePoint <= 0x9f);
    });

  return [filename, percentDecodedFilename].every(
    (candidate) =>
      candidate.trim().length > 0 &&
      !candidate.includes('/') &&
      !candidate.includes('\\') &&
      !hasControlCharacter(candidate),
  );
};

export type TextUploadValidationCode =
  | 'upload_file_type_invalid'
  | 'upload_file_mime_invalid'
  | 'upload_file_too_large'
  | 'upload_filename_invalid';

export const validateTextUploadFile = (
  file: File,
): TextUploadValidationCode | null => {
  if (!isSafeTextUploadFilename(file.name)) return 'upload_filename_invalid';
  if (!file.name.toLowerCase().endsWith(TEXT_UPLOAD_ACCEPT)) {
    return 'upload_file_type_invalid';
  }

  const contentType = file.type.split(';', 1)[0].trim().toLowerCase();
  if (contentType && !ALLOWED_CONTENT_TYPES.has(contentType)) {
    return 'upload_file_mime_invalid';
  }

  if (file.size > MAX_TEXT_UPLOAD_BYTES) return 'upload_file_too_large';
  return null;
};
