// confirmAsk() — yes/no for delete / cancel / irreversible actions. Mount <ConfirmHost/> once (src/main.jsx).
//   if (await confirmAsk({ title: 'বিল বাতিল করবেন?', body: '৩টা আইটেম মুছে যাবে', tone: 'danger' })) clear();

import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, HelpCircle } from 'lucide-react';
import { cx, lx } from '../../lib/format';
import { useLayer, trapTab } from './core';

let queue = [];
let listener = null;

/** Promise<boolean>. Options: { title, body, confirmText='হ্যাঁ, করুন', cancelText='না', tone: 'danger'|'default' }. */
export function confirmAsk(opts = {}) {
    return new Promise((resolve) => {
        const item = { ...opts, resolve, id: Math.random().toString(36).slice(2) };
        queue = [...queue, item];
        if (listener) listener([...queue]);
        else {
            // no host mounted → fall back to "no" rather than a blocking window.confirm
            queue = queue.filter((q) => q !== item);
            resolve(false);
        }
    });
}

export function ConfirmHost() {
    const [items, setItems] = useState(queue);
    useEffect(() => {
        listener = setItems;
        setItems([...queue]);
        return () => {
            listener = null;
        };
    }, []);
    const cur = items[0];
    const answer = (v) => {
        cur?.resolve(v);
        queue = queue.filter((q) => q !== cur);
        setItems([...queue]);
    };
    return <ConfirmDialog key={cur?.id} item={cur} onAnswer={answer} />;
}

function ConfirmDialog({ item, onAnswer }) {
    const open = !!item;
    const titleId = useId();
    const bodyId = useId();
    const panelRef = useRef(null);
    const okRef = useRef(null);
    const noRef = useRef(null);
    const opener = useRef(null);
    useLayer(open, 'confirm', { escape: () => onAnswer(false) });
    useEffect(() => {
        if (!open) return undefined;
        opener.current = document.activeElement;
        // danger → focus "না" so Enter never deletes by accident
        const t = setTimeout(() => (item.tone === 'danger' ? noRef : okRef).current?.focus(), 30);
        return () => {
            clearTimeout(t);
            const o = opener.current;
            setTimeout(() => o?.isConnected && o.focus?.({ preventScroll: true }), 0);
        };
    }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
    if (!open) return null;
    const danger = item.tone === 'danger';
    const Icon = danger ? AlertTriangle : HelpCircle;
    return createPortal(
        <div data-overlay-panel className="fixed inset-0 z-[75] flex items-center justify-center p-4" lang="bn">
            <div className="anim-fade absolute inset-0 bg-slate-900/50" aria-hidden="true" />
            <div
                ref={panelRef}
                role="alertdialog"
                aria-modal="true"
                aria-labelledby={titleId}
                aria-describedby={item.body ? bodyId : undefined}
                onKeyDown={(e) => trapTab(e, panelRef.current)}
                className="anim-sheet relative w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl"
            >
                <div className="flex items-start gap-3">
                    <span className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-full', danger ? 'bg-rose-50 text-rose-600' : 'bg-brand-50 text-brand-700')}>
                        <Icon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                        <h2 id={titleId} className="text-base font-semibold">
                            {item.title || lx('নিশ্চিত?', 'Are you sure?')}
                        </h2>
                        {item.body && (
                            <div id={bodyId} className="mt-1 text-sm text-slate-600">
                                {item.body}
                            </div>
                        )}
                    </div>
                </div>
                <div className="mt-5 flex gap-2">
                    <button ref={noRef} type="button" onClick={() => onAnswer(false)} className="h-11 flex-1 rounded-xl border border-line bg-white text-[15px] font-medium hover:bg-slate-50">
                        {item.cancelText || lx('না', 'No')}
                    </button>
                    <button
                        ref={okRef}
                        type="button"
                        onClick={() => onAnswer(true)}
                        className={cx('h-11 flex-[1.4] rounded-xl text-[15px] font-semibold text-white shadow-sm', danger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-brand-700 hover:bg-brand-800')}
                    >
                        {item.confirmText || lx('হ্যাঁ, করুন', 'Yes, do it')}
                    </button>
                </div>
            </div>
        </div>,
        document.body,
    );
}
