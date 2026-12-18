// An old AI page's address (bookmarks, links) → the page's home + the ONE AI drawer on the same subject
// (owner 2026-11-18: one engine everywhere; no separate AI pages). e.g. /pharmacy/assistant → /pharmacy + "দোকানের হিসাব".

import { useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import { openAi } from './openAi';

export default function OpenAiRoute({ to, ctx = {} }) {
    useEffect(() => {
        // no cleanup: <Navigate> unmounts this at once — the drawer must still open on the new page
        setTimeout(() => openAi(ctx), 120);
    }, []); // eslint-disable-line react-hooks/exhaustive-deps
    return <Navigate to={to} replace />;
}
