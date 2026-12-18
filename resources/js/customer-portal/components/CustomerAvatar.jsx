import { useState } from "react";

import { customerInitials } from "./portalIcons";

/** The customer's photo (uploaded, or from Google sign-in), or their initials when there is none or it fails to load. */
export default function CustomerAvatar({ customer, className = "" }) {
    const [failedUrl, setFailedUrl] = useState(null);
    const url = customer?.photo_url;

    return (
        <span className={`grid shrink-0 place-items-center overflow-hidden rounded-full bg-blue-600 font-bold text-white ${className}`}>
            {url && failedUrl !== url ? (
                // Google refuses some photo requests that carry a referrer.
                <img src={url} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" onError={() => setFailedUrl(url)} />
            ) : (
                customerInitials(customer?.name)
            )}
        </span>
    );
}
