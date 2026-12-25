/** Placeholder: the BRD has not chosen a business name yet. */
export const BRAND = 'TradeHarbor';

export const DESTINATIONS = [
  'India',
  'United Arab Emirates',
  'Singapore',
  'Germany',
  'United Kingdom',
  'United States',
];

export const photo = (key: string) => (key.startsWith('data:') ? key : `img/${key}.jpg`);

export function imageFor(item: { photo?: string | null; art?: string }): string {
  return photo(item.photo || item.art || 'warehouse');
}
