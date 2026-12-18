import { lazy, Suspense, useCallback, useEffect, useState } from 'react';

import { ACCOUNT_MENU_EVENT } from '@frontend/utils/accountPages';

const CustomerAccountSheet = lazy(() => import('@customerPortal/components/CustomerAccountSheet'));

/** Renders the account menu sheet once something asks for it (openCustomerAccountMenu), so pages load without it. */
export default function CustomerAccountMenuHost() {
    const [requested, setRequested] = useState(false);
    const [open, setOpen] = useState(false);
    const close = useCallback(() => setOpen(false), []);

    useEffect(() => {
        const show = () => {
            setRequested(true);
            // Mount closed first, then open, so the sheet slides up.
            window.setTimeout(() => setOpen(true), 30);
        };
        window.addEventListener(ACCOUNT_MENU_EVENT, show);
        return () => window.removeEventListener(ACCOUNT_MENU_EVENT, show);
    }, []);

    if (!requested) return null;

    return (
        <Suspense fallback={null}>
            <CustomerAccountSheet open={open} onClose={close} />
        </Suspense>
    );
}
