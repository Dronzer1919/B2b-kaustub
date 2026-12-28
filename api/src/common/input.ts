/** Request bodies are untrusted: read them only through these. */
export type Body = Record<string, unknown> | null | undefined;

export const text = (body: Body, key: string, max = 500): string =>
  typeof body?.[key] === 'string' ? (body[key] as string).trim().slice(0, max) : '';

export const number = (body: Body, key: string): number =>
  typeof body?.[key] === 'number' && Number.isFinite(body[key]) ? (body[key] as number) : NaN;

export const round = (value: number) => Math.round(value * 100) / 100;
