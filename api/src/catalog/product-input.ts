import { Body, number, round } from '../common/input.js';

export const MAX_IMAGES = 6;
export const MAX_BREAKS = 5;
const MAX_IMAGE_CHARS = 1_500_000;
const IMAGE = /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/;

/** The uploaded pictures, main one first. `photo` alone is still accepted. */
export function readImages(body: Body): { images: string[]; problem?: string } {
  const given = Array.isArray(body?.['images'])
    ? (body['images'] as unknown[])
    : body?.['photo']
      ? [body['photo']]
      : [];
  if (given.length > MAX_IMAGES) return { images: [], problem: `Add at most ${MAX_IMAGES} images.` };
  if (!given.every((v): v is string => typeof v === 'string' && IMAGE.test(v)))
    return { images: [], problem: 'Use PNG, JPEG or WebP images.' };
  if (given.some((v) => v.length > MAX_IMAGE_CHARS))
    return { images: [], problem: 'Each image must be about 1 MB or smaller.' };
  return { images: given };
}

/** Bulk prices above the minimum order, or undefined when none were sent. */
export function readPriceBreaks(body: Body, price: number, moq: number) {
  const value = body?.['priceBreaks'];
  if (value === undefined || value === null) return { breaks: undefined };
  if (!Array.isArray(value) || value.length > MAX_BREAKS)
    return { breaks: [], problem: `Add at most ${MAX_BREAKS} bulk prices.` };
  const breaks = (value as Body[]).map((row) => ({
    minQty: number(row, 'minQty'),
    unitPrice: round(number(row, 'unitPrice')),
  }));
  let last = { minQty: moq, unitPrice: price };
  for (const next of breaks) {
    if (!Number.isInteger(next.minQty) || !(next.minQty > last.minQty && next.minQty <= 1e8))
      return { breaks, problem: 'Each quantity must be higher than the one before it and the MOQ.' };
    if (!(next.unitPrice >= 0.01 && next.unitPrice < last.unitPrice))
      return { breaks, problem: 'Each bulk price must be lower than the one before it.' };
    last = next;
  }
  return { breaks };
}
