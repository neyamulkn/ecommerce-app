import { ChevronDown, LogOut, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import useStoreText from "@frontend/hooks/useStoreText";

import { portalIcon } from "@customerPortal/components/portalIcons";
import useCustomerAccountMenu from "@customerPortal/hooks/useCustomerAccountMenu";

export default function CustomerAccountActions({ className = "" }) {
    const containerRef = useRef(null);
    const [open, setOpen] = useState(false);
    const [signingOut, setSigningOut] = useState(false);
    const { customer, firstName, shortcuts, accountLinks, signOut } = useCustomerAccountMenu({ includeModuleSections: open });
    const t = useStoreText();

    useEffect(() => {
        const close = (event) => {
            if (containerRef.current && !containerRef.current.contains(event.target))
                setOpen(false);
        };

        document.addEventListener("pointerdown", close);

        return () => document.removeEventListener("pointerdown", close);
    }, []);

    const handleSignOut = async () => {
        setSigningOut(true);
        await signOut();
        setOpen(false);
        setSigningOut(false);
    };

    const menuLink = (item) => {
        const Icon = portalIcon(item.icon);

        return (
            <Link
                key={item.path}
                to={item.path}
                onClick={() => setOpen(false)}
                className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
                <Icon size={17} /> {item.label}
            </Link>
        );
    };

    if (!customer) {
        return (
            <div className={`items-center ${className}`}>
                <Link
                    to="/login"
                    aria-label={t("Sign in")}
                    className="group inline-flex items-center gap-2.5 rounded-xl px-1.5 py-1 text-[var(--theme-heading)] hover:text-[var(--theme-primary)]"
                >
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-[var(--theme-border)] bg-white text-[var(--theme-primary)] transition group-hover:border-[var(--theme-primary)]">
                        <UserRound size={19} />
                    </span>
                    <span className="hidden flex-col leading-tight sm:flex">
                        <span className="text-xs font-medium text-slate-500">{t("Sign in")}</span>
                        <span className="text-sm font-extrabold">{t("My account")}</span>
                    </span>
                </Link>
            </div>
        );
    }

    return (
        <div ref={containerRef} className={`relative ${className}`}>
            <button
                type="button"
                onClick={() => setOpen((value) => !value)}
                className="inline-flex h-10 max-w-48 items-center gap-2 rounded-lg border border-[var(--theme-border)] bg-white px-3 text-sm font-semibold text-[var(--theme-heading)] hover:bg-slate-50"
                aria-expanded={open}
                aria-label="Customer account menu"
            >
                <UserRound size={18} />
                <span className="hidden truncate sm:block">{firstName || "My account"}</span>
                <ChevronDown size={15} className={`transition ${open ? "rotate-180" : ""}`} />
            </button>
            {open ? (
                <div className="absolute right-0 z-[70] mt-2 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
                    <div className="border-b border-slate-100 px-3 py-2">
                        <p className="truncate text-sm font-bold text-slate-900">
                            {customer.name || "Customer"}
                        </p>
                        <p className="truncate text-xs text-slate-500">{customer.email}</p>
                    </div>
                    <div className="border-b border-slate-100 py-1">{shortcuts.map(menuLink)}</div>
                    <div className="border-b border-slate-100 py-1">{accountLinks.map(menuLink)}</div>
                    <button
                        type="button"
                        onClick={handleSignOut}
                        disabled={signingOut}
                        className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-60"
                    >
                        <LogOut size={17} /> {signingOut ? "Signing out..." : "Sign out"}
                    </button>
                </div>
            ) : null}
        </div>
    );
}
