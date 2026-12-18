// A pharmacy's name anywhere on the supplier side opens its quick drawer (PharmacyPeek — owner 2026-11-27: the list
// behind stays where it was; the full page is one tap away inside). Ctrl / ⌘ / middle click = the full page in a new tab.
// No id (shop not in the book) → plain text.
import { Link } from 'react-router-dom';
import { cx } from '../../lib/format';
import { openPharmacyPeek } from './PharmacyPeek';

export default function PharmacyLink({ id, children, className }) {
    if (!id) return <span className={className}>{children}</span>;
    return (
        <Link
            to={`/supplier/pharmacies/${id}`}
            onClick={(e) => {
                e.stopPropagation();
                if (e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1) return;
                e.preventDefault();
                openPharmacyPeek(id);
            }}
            className={cx('hover:text-brand-700 hover:underline', className)}
        >
            {children}
        </Link>
    );
}
