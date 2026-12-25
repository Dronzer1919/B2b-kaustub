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

export function imageFor(item: { photo?: string | null; art?: string; category?: string }): string {
  if (item.photo) return item.photo;
  return item.art ? `art/${item.art}.svg` : `${item.category}.svg`;
}
