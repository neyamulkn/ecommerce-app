import { useEffect, useState } from "react";

import CustomerNotificationBell from "@customerPortal/components/CustomerNotificationBell";
import { CUSTOMER_SESSION_EVENT, getSavedCustomer } from "@customerPortal/lib/customerSession";

/**
 * The signed-in customer's notification bell for a site header; nothing while signed out. Like the language
 * switcher, the host shares it with every theme: import it from "@frontend/components/CustomerHeaderBell".
 */
export default function CustomerHeaderBell({ className = "" }) {
    const [customer, setCustomer] = useState(getSavedCustomer);

    useEffect(() => {
        const sync = (event) => setCustomer(event?.detail?.customer || getSavedCustomer());
        window.addEventListener(CUSTOMER_SESSION_EVENT, sync);
        window.addEventListener("storage", sync);
        return () => {
            window.removeEventListener(CUSTOMER_SESSION_EVENT, sync);
            window.removeEventListener("storage", sync);
        };
    }, []);

    if (!customer) return null;

    return (
        <div className={className}>
            <CustomerNotificationBell />
        </div>
    );
}
