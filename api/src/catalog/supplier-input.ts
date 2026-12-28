import { Body, number, text } from '../common/input.js';

/** A new manufacturer as typed in, and what is wrong with it. */
export function readSupplier(body: Body) {
  const fields: Record<string, string> = {};
  const read = (key: string, min: number, max: number) => {
    const value = text(body, key, max + 1);
    if (value.length < min || value.length > max) fields[key] = `Use ${min} to ${max} characters.`;
    return value;
  };
  const list = (key: string): string[] => {
    const value = body?.[key];
    if (!Array.isArray(value)) return [];
    const items = value.filter((v): v is string => typeof v === 'string').map((v) => v.trim());
    return [...new Set(items.filter(Boolean).map((v) => v.slice(0, 60)))].slice(0, 20);
  };
  const count = (key: string, max: number) => {
    const value = number(body, key);
    if (!Number.isInteger(value) || value < 0 || value > max)
      fields[key] = `Enter a whole number from 0 to ${max}.`;
    return value;
  };
  const input = {
    name: read('name', 2, 80),
    country: read('country', 2, 60),
    city: read('city', 2, 60),
    about: read('about', 1, 500),
    employees: read('employees', 1, 20),
    category: text(body, 'category', 20),
    shipsTo: list('shipsTo'),
    years: count('years', 200),
    factorySize: count('factorySize', 10_000_000),
    capabilities: list('capabilities'),
    certifications: list('certifications'),
  };
  if (!['electronics', 'grocery'].includes(input.category)) fields['category'] = 'Choose a category.';
  if (!input.shipsTo.length) fields['shipsTo'] = 'Choose at least one destination.';
  return { input, fields };
}

export type SupplierDraft = ReturnType<typeof readSupplier>['input'];

/** A new manufacturer has no history yet, and is verified separately. */
export const newSupplierDoc = (id: string, input: SupplierDraft) => ({
  id,
  ...input,
  verified: false,
  rating: 0,
  reviews: 0,
  responseHours: 24,
  responseRate: 0,
  onTimePercent: 0,
  businessType: 'Manufacturer',
  cover: 'factory',
  createdAt: new Date().toISOString(),
});
