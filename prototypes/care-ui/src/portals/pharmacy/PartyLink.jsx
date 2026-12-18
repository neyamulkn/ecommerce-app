// A customer's or supplier's name anywhere on the pharmacy side opens its quick drawer (CustomerPeek / SupplierPeek —
// owner 2026-11-27: "এই লোকের অবস্থা কী" without leaving the list you are on; the full page is one tap inside).
// Ctrl / ⌘ / middle click = the full page in a new tab. No id (walk-in, or not in the book) → plain text.
import { Link } from 'react-router-dom';
import { cx } from '../../lib/format';
import { openSupplierPeek } from './supplierPeekEvents';

const CUSTOMER_EVT = 'customer-peek';
/** The customer quick drawer from anywhere (host: CustomerPeekHost in the pharmacy shell). */
export const openCustomerPeek = (id) => window.dispatchEvent(new CustomEvent(CUSTOMER_EVT, { detail: { id } }));
export const CUSTOMER_PEEK_EVT = CUSTOMER_EVT;

function PartyLink({ to, open, children, className }) {
    return (
        <Link
            to={to}
            onClick={(e) => {
                e.stopPropagation();
                if (e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1) return;
                e.preventDefault();
                open();
            }}
            className={cx('hover:text-brand-700 hover:underline', className)}
        >
            {children}
        </Link>
    );
}

export function CustomerLink({ id, children, className }) {
    if (id == null || id === 0) return <span className={className}>{children}</span>; // 0 = walk-in
    return (
        <PartyLink to={`/pharmacy/customers/${id}`} open={() => openCustomerPeek(id)} className={className}>
            {children}
        </PartyLink>
    );
}

export function SupplierLink({ id, children, className }) {
    if (id == null) return <span className={className}>{children}</span>;
    return (
        <PartyLink to={`/pharmacy/suppliers/${id}`} open={() => openSupplierPeek(id)} className={className}>
            {children}
        </PartyLink>
    );
}
