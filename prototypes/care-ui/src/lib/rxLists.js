// Prescription pick-lists — now part of the site-wide registry (lib/pickLists.js, keys "rx.cc", "rx.when"…).
// Kept so older imports keep working: rxListOf(st, 'cc', doctorId) = pickListOf(st, 'rx.cc', doctorId).

import { PICK_LISTS, pickListOf } from './pickLists';

const TEXT_KEYS = ['cc', 'dx', 'tests', 'when', 'route', 'advice'];

export const rxListOf = (st, key, doctorId) => pickListOf(st, `rx.${key}`, doctorId);
