// Mounted once in AppShell: the ✨ button in the top bar + the AI drawer, opened by openAi(ctx) from any page.
// Each open gets a fresh panel (key) so a page's "এই রোগী নিয়ে AI" always starts on that patient.

import { Suspense, lazy, useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { Drawer } from '../kit';
import { useStore } from '../../mock/store';
import { aiPortalFor } from '../../lib/ai/portals';
import { AI_EVENT, openAi } from './openAi';

// the panel (and the booking sheet it uses) loads only when someone opens AI — the shell stays light
const AiPanel = lazy(() => import('./AiPanel'));

export function AiTopButton({ home }) {
    const st = useStore();
    const { pathname } = useLocation(); // the AI knows which page it was opened on (lib/ai/pages.js)
    if (!aiPortalFor(home, st)) return null;
    return (
        <button type="button" onClick={() => openAi({ page: pathname })} data-tour="ai-btn" className="flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-sm font-medium text-violet-800 hover:bg-violet-50" aria-label="AI সহায়তা" title="AI সহায়তা">
            <Sparkles className="h-5 w-5" /> <span className="hidden xl:inline">AI</span>
        </button>
    );
}

export default function AiHost({ home }) {
    const st = useStore();
    const cfg = aiPortalFor(home, st);
    const [open, setOpen] = useState(null); // { ctx, n }
    useEffect(() => {
        const on = (e) => setOpen((o) => ({ ctx: e.detail || {}, n: (o?.n || 0) + 1 }));
        window.addEventListener(AI_EVENT, on);
        return () => window.removeEventListener(AI_EVENT, on);
    }, []);
    if (!cfg || !open) return null;
    return (
        <Drawer open onClose={() => setOpen(null)} title={`✨ ${cfg.title}`} subtitle={cfg.sub} wide bodyClassName="p-0! overflow-hidden! flex flex-col">
            <Suspense fallback={<p className="p-4 text-sm text-muted">AI খুলছে…</p>}>
                <AiPanel key={open.n} cfg={cfg} start={open.ctx} inDrawer onNavigate={() => setOpen(null)} />
            </Suspense>
        </Drawer>
    );
}
