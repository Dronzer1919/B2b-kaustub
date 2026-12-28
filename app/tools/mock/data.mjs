// The mock answers from the same sample data as the backend, which owns it.
import { resolve } from 'node:path';
import { loadData as read } from '../../../api/data/catalogue.mjs';

export { buildProducts, offerFrom, round, tiersFor } from '../../../api/data/catalogue.mjs';

const data = read(resolve(process.cwd(), '../api/data'));

/** A fresh, changeable copy for one mock instance. */
export const loadData = () => structuredClone(data);
