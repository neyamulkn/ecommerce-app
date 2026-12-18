import { useEffect, useRef, useState } from "react";

import FrontendLink from "@frontend/components/navigation/FrontendLink";
import FrontendLogoLink from "@frontend/components/navigation/FrontendLogoLink";
import useFrontendMenu from "@frontend/hooks/useFrontendMenu";
import useHeaderScrollState from "@frontend/hooks/useHeaderScrollState";

import Icon from "../../components/Icon";
import Logo from "../../components/Logo";

export default function GoflyHeader() {
    const scrolled = useHeaderScrollState(8);
    const [mobileOpen, setMobileOpen] = useState(false);
    const navRef = useRef(null);
    const menuItems = useFrontendMenu("header_primary");

    useEffect(() => {
        const closeOnOutsideClick = (event) => {
            if (navRef.current && !navRef.current.contains(event.target)) {
                setMobileOpen(false);
            }
        };
        document.addEventListener("pointerdown", closeOnOutsideClick);
        return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
    }, []);

    return (
        <header
            ref={navRef}
            className={`sticky top-0 z-50 border-b transition-all duration-300 ${
                scrolled
                    ? "border-[#0B1220]/8 bg-white/90 shadow-[0_10px_30px_-24px_rgba(11,18,32,0.35)] backdrop-blur"
                    : "border-transparent bg-white/70 backdrop-blur"
            }`}
        >
            <div className="mx-auto flex h-18 max-w-6xl items-center justify-between gap-4 px-5 py-3 sm:px-8">
                <FrontendLogoLink
                    title="GoFly home"
                    fallback={Logo}
                    logoClassName="h-8"
                />

                {menuItems.length > 0 && (
                    <nav className="hidden items-center gap-7 lg:flex" aria-label="Primary navigation">
                        {menuItems.map((item) => (
                            <FrontendLink
                                key={item.id}
                                href={item.href}
                                target={item.target}
                                rel={item.target ? "noopener noreferrer" : undefined}
                                className="text-sm font-semibold text-[#333B4D] transition-colors hover:text-[#4F46E5]"
                            >
                                {item.label}
                            </FrontendLink>
                        ))}
                    </nav>
                )}

                <div className="flex items-center gap-3">
                    <FrontendLink
                        href="/contact"
                        className="hidden items-center gap-1.5 rounded-full bg-[#0B1220] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#4F46E5] sm:inline-flex"
                    >
                        Get Started
                        <Icon name="ArrowRight" size={15} />
                    </FrontendLink>
                    {menuItems.length > 0 && (
                        <button
                            type="button"
                            onClick={() => setMobileOpen((value) => !value)}
                            className="grid h-10 w-10 place-items-center rounded-xl border border-[#0B1220]/10 text-[#0B1220] lg:hidden"
                            aria-label="Toggle navigation menu"
                            aria-expanded={mobileOpen}
                        >
                            <Icon name={mobileOpen ? "X" : "Menu"} size={19} />
                        </button>
                    )}
                </div>
            </div>

            {mobileOpen && menuItems.length > 0 ? (
                <nav className="border-t border-[#0B1220]/8 bg-white px-5 py-3 lg:hidden" aria-label="Mobile navigation">
                    {menuItems.map((item) => (
                        <FrontendLink
                            key={item.id}
                            href={item.href}
                            target={item.target}
                            rel={item.target ? "noopener noreferrer" : undefined}
                            onClick={() => setMobileOpen(false)}
                            className="block rounded-lg px-3 py-2.5 text-sm font-semibold text-[#333B4D] hover:bg-[#F6F7FB] hover:text-[#4F46E5]"
                        >
                            {item.label}
                        </FrontendLink>
                    ))}
                    <FrontendLink
                        href="/contact"
                        onClick={() => setMobileOpen(false)}
                        className="mt-2 block rounded-xl bg-[#0B1220] px-4 py-2.5 text-center text-sm font-bold text-white"
                    >
                        Get Started
                    </FrontendLink>
                </nav>
            ) : null}
        </header>
    );
}
