/**
 * Files sent with a question (`attachments` on the query), for example an old
 * reading as a PDF. A PDF may have at most 600 pages and no password, everything sent
 * must fit in 1,000,000 tokens, and we add no limit beyond the 25 MB request body. Send a larger PDF by link, as
 * a block with `source: { type: 'url', url }`.
 */
import { InvalidInputError } from './exceptions';
import { toBase64 } from './palmistry';

/** The kinds of file a question takes. Save a document of another kind as a PDF or as text first. */
export type QuestionFileType =
  | 'application/pdf'
  | 'text/plain'
  | 'text/csv'
  | 'text/markdown'
  | 'application/json';

/** A file to read with a question. A file path is not read: pass the contents. */
export interface QuestionFile {
  /** A PDF: its bytes or their base64. A text file: the text itself or its bytes. */
  data: Uint8Array | ArrayBuffer | string;
  mediaType: QuestionFileType;
  /** The name the model reads, such as `kundli-2024.pdf`. Up to 120 characters are read. */
  title?: string;
}

/** A file as the API takes it. */
export interface QuestionFileBlock {
  type: 'document';
  title?: string;
  source:
    | { type: 'base64' | 'text'; media_type: QuestionFileType; data: string }
    | { type: 'url'; url: string };
}

/**
 * `code` values the API sends for a refused file. None is charged. `READER_BUSY`
 * and `UNAVAILABLE` are HTTP 503 and may be sent again; the others are HTTP 400.
 */
export const AttachmentInputErrorCode = {
  ATTACHMENT_INPUT_REQUIRES_PRO_ULTRA: 'ATTACHMENT_INPUT_REQUIRES_PRO_ULTRA',
  ATTACHMENT_INPUT_TOO_LONG: 'ATTACHMENT_INPUT_TOO_LONG',
  ATTACHMENT_INPUT_UNSUPPORTED_TYPE: 'ATTACHMENT_INPUT_UNSUPPORTED_TYPE',
  ATTACHMENT_INPUT_INVALID_URL: 'ATTACHMENT_INPUT_INVALID_URL',
  ATTACHMENT_INPUT_UNREADABLE: 'ATTACHMENT_INPUT_UNREADABLE',
  ATTACHMENT_INPUT_INVALID: 'ATTACHMENT_INPUT_INVALID',
  ATTACHMENT_INPUT_READER_BUSY: 'ATTACHMENT_INPUT_READER_BUSY',
  ATTACHMENT_INPUT_UNAVAILABLE: 'ATTACHMENT_INPUT_UNAVAILABLE',
  ATTACHMENT_INPUT_REJECTED: 'ATTACHMENT_INPUT_REJECTED',
} as const;
export type AttachmentInputErrorCode = (typeof AttachmentInputErrorCode)[keyof typeof AttachmentInputErrorCode];

/** One file as the API takes it. A block already in that shape is sent as it is. */
export function encodeQuestionFile(file: QuestionFile | QuestionFileBlock): QuestionFileBlock {
  if (file && typeof file === 'object' && 'source' in file) return file;
  const { mediaType, title } = file ?? ({} as QuestionFile);
  if (!mediaType) throw new InvalidInputError("A file needs its mediaType, such as 'application/pdf'");
  const isPdf = mediaType === 'application/pdf';
  const data = isPdf ? pdfData(file.data) : textData(file.data);
  if (!data.trim()) throw new InvalidInputError('The file is empty');
  return {
    type: 'document',
    ...(title && { title }),
    source: { type: isPdf ? 'base64' : 'text', media_type: mediaType, data },
  };
}

export function encodeQuestionFiles(files: Array<QuestionFile | QuestionFileBlock>): QuestionFileBlock[] {
  return files.map(encodeQuestionFile);
}

function asBytes(data: unknown): Uint8Array {
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (data instanceof Uint8Array) return data;
  throw new InvalidInputError('data must be the file contents: bytes or a string');
}

function pdfData(data: unknown): string {
  if (typeof data !== 'string') return toBase64(asBytes(data));
  return data.trim().replace(/^data:application\/pdf;base64,/, '');
}

function textData(data: unknown): string {
  if (typeof data === 'string') return data;
  const bytes = asBytes(data);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new InvalidInputError('A text file must be UTF-8');
  }
}
