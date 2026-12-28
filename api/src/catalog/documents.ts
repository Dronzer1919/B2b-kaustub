/** The first bytes each accepted type must start with, so the label cannot be faked. */
const SIGNATURES: Record<string, number[]> = {
  'application/pdf': [0x25, 0x50, 0x44, 0x46],
  'image/png': [0x89, 0x50, 0x4e, 0x47],
  'image/jpeg': [0xff, 0xd8, 0xff],
};

export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
export const MAX_DOCUMENTS = 20;
/** A registration sends its documents in one request, so they are limited together. */
export const MAX_APPLICATION_DOCUMENTS = 5;

/** The size of an acceptable data URL, or why it is refused. */
export function checkDocument(content: unknown): { size: number } | { problem: string } {
  const match =
    typeof content === 'string'
      ? /^data:(application\/pdf|image\/png|image\/jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(content)
      : null;
  if (!match) return { problem: 'Choose a PDF, PNG or JPEG file.' };
  const bytes = Buffer.from(match[2]!, 'base64');
  if (bytes.length > MAX_DOCUMENT_BYTES) return { problem: 'The file is larger than 5 MB.' };
  if (!SIGNATURES[match[1]!]!.every((byte, i) => bytes[i] === byte))
    return { problem: 'Choose a PDF, PNG or JPEG file.' };
  return { size: bytes.length };
}
