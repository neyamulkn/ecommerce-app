import { Menu, X } from "lucide-react";
import { useState } from "react";

import CustomerAccountActions from "@frontend/components/CustomerAccountActions";
import CustomerHeaderBell from "@frontend/components/CustomerHeaderBell";
import FrontendLink from "@frontend/components/navigation/FrontendLink";
import FrontendLogoLink from "@frontend/components/navigation/FrontendLogoLink";
import useFrontendMenu from "@frontend/hooks/useFrontendMenu";

export default function DefaultHeader() {
    const [open, setOpen] = useState(false);
    const menuItems = useFrontendMenu("header_primary");

    return (
        <header className="sticky top-0 z-50 border-b border-[var(--theme-border)] bg-white/95 backdrop-blur">
            <div className="mx-auto flex min-h-16 max-w-[var(--theme-container)] items-center justify-between gap-5 px-5">
                <FrontendLogoLink
                    title="Home"
                    logoClassName="h-9"
                    className="text-lg font-extrabold text-[var(--theme-heading)]"
                />
                {menuItems.length > 0 && (
                    <>
                        <nav
                            className="hidden items-center gap-6 md:flex"
                            aria-label="Primary navigation"
                        >
                            {menuItems.map((link) => (
                                <FrontendLink
                                    key={link.id}
                                    href={link.href}
                                    target={link.target}
                                    className="text-sm font-semibold text-[var(--theme-text)] hover:text-[var(--theme-primary)]"
                                >
                                    {link.label}
                                </FrontendLink>
                            ))}
                        </nav>
                        <button
                            type="button"
                            className="grid h-10 w-10 place-items-center rounded-lg border border-[var(--theme-border)] md:hidden"
                            onClick={() => setOpen((value) => !value)}
                            aria-expanded={open}
                            aria-label="Toggle navigation"
                        >
                            {open ? <X size={20} /> : <Menu size={20} />}
                        </button>
                    </>
                )}
                <CustomerHeaderBell />
                <CustomerAccountActions />
            </div>
            {open && menuItems.length > 0 && (
                <nav
                    className="border-t border-[var(--theme-border)] bg-white px-5 py-3 md:hidden"
                    aria-label="Mobile navigation"
                >
                    {menuItems.map((link) => (
                        <FrontendLink
                            key={link.id}
                            href={link.href}
                            target={link.target}
                            onClick={() => setOpen(false)}
                            className="block rounded-lg px-3 py-2 text-sm font-semibold hover:bg-slate-50"
                        >
                            {link.label}
                        </FrontendLink>
                    ))}
                </nav>
            )}
        </header>
    );
}
