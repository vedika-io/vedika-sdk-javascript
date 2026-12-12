/**
 * Photos sent with a question (`images` on the query), for example a photo of a
 * kundli chart. Needs `speed: 'pro-ultra'`.
 */
import { InvalidInputError } from './exceptions';
import { encodePalmImage } from './palmistry';
import type { PalmImage } from './palmistry';

/**
 * A photo to read with a question: bytes, `{ base64 }`, a `data:image/...` URI,
 * a bare base64 string or a public `https://` URL. JPEG, PNG, WebP or GIF, 5 MB
 * or smaller once decoded. A file path is not read: pass the bytes.
 */
export type QuestionImage = PalmImage;

/** The most photos one question takes. */
export const MAX_QUESTION_IMAGES = 5;

/**
 * `code` values the API sends for a refused photo (all HTTP 400, not charged).
 */
export const ImageInputErrorCode = {
  IMAGE_INPUT_REQUIRES_PRO_ULTRA: 'IMAGE_INPUT_REQUIRES_PRO_ULTRA',
  IMAGE_INPUT_TOO_MANY: 'IMAGE_INPUT_TOO_MANY',
  IMAGE_INPUT_TOO_LARGE: 'IMAGE_INPUT_TOO_LARGE',
  IMAGE_INPUT_UNSUPPORTED_TYPE: 'IMAGE_INPUT_UNSUPPORTED_TYPE',
  IMAGE_INPUT_INVALID: 'IMAGE_INPUT_INVALID',
  IMAGE_INPUT_INVALID_URL: 'IMAGE_INPUT_INVALID_URL',
} as const;
export type ImageInputErrorCode = (typeof ImageInputErrorCode)[keyof typeof ImageInputErrorCode];

const BASE64 = /^[A-Za-z0-9+/\r\n]+={0,2}$/;

/** Turn one photo into the string the API takes. Never reads a file. */
export function encodeQuestionImage(image: QuestionImage): string {
  if (typeof image === 'string') {
    const text = image.trim();
    if (text.startsWith('data:') || text.startsWith('https://') || (text.length >= 16 && BASE64.test(text))) return text;
    throw new InvalidInputError('A question image string must be a data: URI, base64 or an https URL; pass file contents as bytes');
  }
  return encodePalmImage(image);
}

export function encodeQuestionImages(images: QuestionImage[]): string[] {
  if (images.length > MAX_QUESTION_IMAGES) {
    throw new InvalidInputError(`Send at most ${MAX_QUESTION_IMAGES} images per question`);
  }
  return images.map(encodeQuestionImage);
}
