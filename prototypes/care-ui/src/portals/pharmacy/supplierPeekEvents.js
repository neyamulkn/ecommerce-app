// Open the supplier quick drawer (SupplierPeek) or a row's daily job from anywhere on the pharmacy side. Its own tiny
// file so the list, the drawer and the page never import each other (no import cycle).
export const SUPPLIER_PEEK_EVT = 'supplier-peek';
/** The quick drawer for one supplier. */
export const openSupplierPeek = (id) => window.dispatchEvent(new CustomEvent(SUPPLIER_PEEK_EVT, { detail: { id } }));
/** A row's daily job straight away: job = 'pay' (টাকা দিন). অর্ডার দিন is a page (/pharmacy/buy-list/new?sup=). */
export const openSupplierJob = (id, job) => window.dispatchEvent(new CustomEvent(SUPPLIER_PEEK_EVT, { detail: { id, job } }));
