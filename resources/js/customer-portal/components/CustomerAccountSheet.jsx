import { ChevronRight, LogOut, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";

import CustomerAvatar from "./CustomerAvatar";
import { portalIcon } from "./portalIcons";
import useCustomerAccountMenu from "../hooks/useCustomerAccountMenu";

/**
 * The account menu as a bottom sheet on phones and tablets: the customer, every account section and Sign out.
 * Any page opens it (the theme's Account tab); outside it, Escape or a section link closes it.
 */
export default function CustomerAccountSheet({ open, onClose }) {
    const { pathname } = useLocation();
    const { customer, navigation, signOut } = useCustomerAccountMenu({ includeModuleSections: open });

    // Close when the page changes (not on mount: the sheet may mount already open), on Escape, and keep the page
    // behind from scrolling.
    const shownPath = useRef(pathname);
    useEffect(() => {
        if (shownPath.current !== pathname) onClose();
        shownPath.current = pathname;
    }, [pathname, onClose]);
    useEffect(() => {
        if (!open) return undefined;
        const escape = (event) => event.key === "Escape" && onClose();
        const overflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        document.addEventListener("keydown", escape);
        return () => {
            document.body.style.overflow = overflow;
            document.removeEventListener("keydown", escape);
        };
    }, [open, onClose]);

    const handleSignOut = async () => {
        await signOut();
        onClose();
    };

    const isActive = (item) =>
        item.end ? pathname === item.path : pathname === item.path || pathname.startsWith(`${item.path}/`) || Boolean(item.match?.test(pathname));

    return (
        <div className={`customer-portal fixed inset-0 z-[1100] lg:hidden ${open ? "" : "pointer-events-none"}`} aria-hidden={!open}>
            <button
                type="button"
                tabIndex={open ? 0 : -1}
                aria-label="Close account menu"
                onClick={onClose}
                className={`absolute inset-0 bg-slate-950/45 transition-opacity duration-300 ${open ? "opacity-100" : "opacity-0"}`}
            />
            <div
                role="dialog"
                aria-modal="true"
                aria-label="Account menu"
                className={`absolute inset-x-0 bottom-0 mx-auto max-h-[85svh] max-w-xl overflow-y-auto rounded-t-3xl bg-white pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl transition-transform duration-300 ease-out ${open ? "translate-y-0" : "translate-y-full"}`}
            >
                <div className="sticky top-0 z-10 bg-white px-4 pb-3 pt-2.5">
                    <span className="mx-auto mb-3 block h-1 w-9 rounded-full bg-slate-200" aria-hidden="true" />
                    <div className="flex items-center gap-3 rounded-2xl bg-blue-50 p-3">
                        <CustomerAvatar customer={customer} className="size-12 text-sm ring-2 ring-white" />
                        <span className="min-w-0 flex-1">
                            <span className="block truncate text-base font-bold text-slate-900">{customer?.name}</span>
                            <span className="block truncate text-[13px] text-slate-500">{customer?.email}</span>
                        </span>
                        <button
                            type="button"
                            tabIndex={open ? 0 : -1}
                            onClick={onClose}
                            title="Close account menu"
                            className="grid size-8 shrink-0 place-items-center self-start rounded-full bg-white text-slate-500"
                            aria-label="Close"
                        >
                            <X size={16} />
                        </button>
                    </div>
                </div>

                <nav className="mx-4 divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200" aria-label="Account">
                    {navigation.map((item) => {
                        const Icon = portalIcon(item.icon);
                        const active = isActive(item);
                        return (
                            <Link
                                key={item.path}
                                to={item.path}
                                tabIndex={open ? 0 : -1}
                                onClick={onClose}
                                title={item.label}
                                aria-current={active ? "page" : undefined}
                                className={`flex items-center gap-3 px-3.5 py-3 text-[15px] font-medium transition active:bg-blue-50 ${active ? "bg-blue-50 text-blue-700" : "text-slate-700"}`}
                            >
                                <span className={`grid size-9 shrink-0 place-items-center rounded-full ${active ? "bg-blue-600 text-white" : "bg-blue-50 text-blue-600"}`}>
                                    <Icon size={18} strokeWidth={1.75} />
                                </span>
                                <span className="flex-1">{item.label}</span>
                                <ChevronRight size={16} className={active ? "text-blue-600" : "text-slate-300"} />
                            </Link>
                        );
                    })}
                </nav>

                <div className="px-4 pt-3">
                    <button
                        type="button"
                        tabIndex={open ? 0 : -1}
                        onClick={handleSignOut}
                        title="Sign out"
                        className="flex w-full items-center justify-center gap-2 rounded-full border border-rose-200 px-3 py-2.5 text-[15px] font-medium text-rose-600 transition active:bg-rose-50"
                    >
                        <LogOut size={17} strokeWidth={1.75} /> Sign out
                    </button>
                </div>
            </div>
        </div>
    );
}
