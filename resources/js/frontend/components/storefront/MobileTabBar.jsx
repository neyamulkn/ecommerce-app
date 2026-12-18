import { BadgePercent, Heart, House, LayoutGrid, UserRound } from "lucide-react";
import { useCallback, useState } from "react";
import { Link, useLocation } from "react-router-dom";

import CategorySheet from "@frontend/components/storefront/CategorySheet";
import useStoreText from "@frontend/hooks/useStoreText";
import useStorefrontCatalog from "@frontend/hooks/useStorefrontCatalog";
import { useWishlistCount } from "@frontend/hooks/useWishlist";

// Screens with their own bottom action bar (product details, checkout) hide the tab bar.
const HIDDEN_ON = [/^\/products\/[^/]+/, /^\/checkout/];

function Badge({ count }) {
    if (!count) return null;

    return (
        <span className="absolute -right-2.5 -top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full border-2 border-white bg-rose-500 px-1 text-[9px] font-bold leading-none text-white">
            {count > 99 ? "99+" : count}
        </span>
    );
}

/**
 * App-style bottom navigation for phones and tablets: Home, Categories, Offers, Wishlist and Account.
 * Cart lives in the header, so the centre slot is a raised Offers button.
 */
export default function MobileTabBar() {
    const t = useStoreText();
    const { pathname } = useLocation();
    const [sheetOpen, setSheetOpen] = useState(false);
    const { categories } = useStorefrontCatalog();
    const wishlistCount = useWishlistCount();
    const closeSheet = useCallback(() => setSheetOpen(false), []);

    if (HIDDEN_ON.some((pattern) => pattern.test(pathname))) return null;

    const tabs = [
        { key: "home", label: t("Home"), icon: House, to: "/", active: pathname === "/" },
        { key: "categories", label: t("Categories"), icon: LayoutGrid, onClick: () => setSheetOpen(true), active: sheetOpen || pathname.startsWith("/products") && !pathname.match(/^\/products\/.+/) },
        { key: "offers", label: t("Offers"), icon: BadgePercent, to: "/offers", active: pathname.startsWith("/offers"), featured: true },
        { key: "wishlist", label: t("Wishlist"), icon: Heart, to: "/account/wishlist", active: pathname.startsWith("/account/wishlist"), count: wishlistCount },
        { key: "account", label: t("Account"), icon: UserRound, to: "/account", active: pathname.startsWith("/account") && !pathname.startsWith("/account/wishlist") || pathname === "/login" },
    ];

    return (
        <>
            <nav aria-label={t("App navigation")} data-mobile-tab-bar=""
                className="fixed inset-x-0 bottom-0 z-[60] border-t border-slate-200/80 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_20px_-12px_rgba(15,23,42,0.25)] backdrop-blur-md lg:hidden">
                <div className="mx-auto grid h-16 max-w-xl grid-cols-5">
                    {tabs.map((tab) => {
                        const Icon = tab.icon;
                        const className = `relative flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition active:scale-90 ${tab.active ? "text-[var(--theme-primary,#2563eb)]" : "text-slate-500"}`;
                        const content = tab.featured ? (
                            <>
                                <span className="-mt-7 grid h-14 w-14 place-items-center rounded-full bg-[var(--theme-primary,#2563eb)] text-white shadow-lg shadow-[var(--theme-primary,#2563eb)]/30 ring-4 ring-white">
                                    <Icon size={24} strokeWidth={2.2} />
                                </span>
                                {tab.label}
                            </>
                        ) : (
                            <>
                                {tab.active ? <span className="absolute top-0 h-[3px] w-8 rounded-b-full bg-[var(--theme-primary,#2563eb)]" /> : null}
                                <span className="relative">
                                    <Icon size={22} strokeWidth={tab.active ? 2.4 : 1.9} />
                                    <Badge count={tab.count} />
                                </span>
                                {tab.label}
                            </>
                        );

                        return tab.to ? (
                            <Link key={tab.key} to={tab.to} className={className} aria-current={tab.active ? "page" : undefined}>{content}</Link>
                        ) : (
                            <button key={tab.key} type="button" onClick={tab.onClick} className={className} aria-expanded={sheetOpen}>{content}</button>
                        );
                    })}
                </div>
            </nav>
            <CategorySheet open={sheetOpen} onClose={closeSheet} categories={categories} />
        </>
    );
}
