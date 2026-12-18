import { ChevronDown, ChevronRight, Globe, Heart, LayoutGrid, Menu, Moon, Search, ShoppingCart, Sun, UserRound, X } from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation, useNavigate } from "react-router-dom";

import CustomerAccountActions from "@frontend/components/CustomerAccountActions";
import CustomerHeaderBell from "@frontend/components/CustomerHeaderBell";
import FrontendLink from "@frontend/components/navigation/FrontendLink";
import FrontendLogoLink from "@frontend/components/navigation/FrontendLogoLink";
import { storeIcon } from "@frontend/components/storefront/storeIcons";
import useFrontendMenu from "@frontend/hooks/useFrontendMenu";
import useColorMode from "@frontend/hooks/useColorMode";
import useLanguageSwitcher from "@frontend/hooks/useLanguageSwitcher";
import useStoreText from "@frontend/hooks/useStoreText";
import useStorefrontCart from "@frontend/hooks/useStorefrontCart";
import useStorefrontCatalog from "@frontend/hooks/useStorefrontCatalog";
import useCustomerAccountMenu from "@customerPortal/hooks/useCustomerAccountMenu";
import { useWishlistCount } from "@frontend/hooks/useWishlist";
import { formatCurrency } from "@/shared/utils/currencyFormat";

const PRIMARY = "bg-[var(--theme-primary,#2563eb)]";

// Loaded the first time it opens, so it costs nothing on page load.
const CartDrawer = lazy(() => import("@frontend/components/storefront/CartDrawer"));
const isWideScreen = () => window.matchMedia("(min-width: 1024px)").matches;

/** Promo strip: the "Header Top Bar" menu (Menu Builder), shown above the header on wide screens. */
/** Language picker; shown only when the site has more than one language. */
function LanguagePicker({ className = "" }) {
    const { languages, locale, selectLanguage, hasMultipleLanguages } = useLanguageSwitcher();
    if (!hasMultipleLanguages) return null;

    return (
        <label className={`relative inline-flex items-center gap-1.5 ${className}`}>
            <Globe size={14} className="pointer-events-none" />
            <select value={locale} onChange={(event) => selectLanguage(event.target.value)} aria-label="Language"
                className="cursor-pointer appearance-none border-0 bg-transparent p-0 pr-1 text-inherit focus:ring-0">
                {languages.map((language) => <option key={language.code} value={language.code} className="text-slate-900">{language.label}</option>)}
            </select>
        </label>
    );
}

function TopBar({ items }) {
    if (items.length === 0) return <div className="hidden justify-end bg-slate-950 px-5 py-2 text-[12px] text-slate-300 md:flex"><LanguagePicker /></div>;

    return (
        <div className="hidden bg-slate-950 text-[12px] font-medium text-slate-300 md:block">
            <div className="mx-auto flex h-9 max-w-[var(--theme-container,1320px)] items-center justify-between gap-6 px-5">
                <div className="flex min-w-0 items-center gap-6 overflow-hidden">
                    {items.slice(0, 4).map((item, index) => (
                        <FrontendLink key={item.id} href={item.href} target={item.target}
                            className={`flex shrink-0 items-center gap-1.5 hover:text-white ${index === 0 ? "text-amber-300" : ""}`}>
                            {item.label}
                        </FrontendLink>
                    ))}
                </div>
                <div className="flex shrink-0 items-center gap-5">
                    {items.slice(4).map((item) => (
                        <FrontendLink key={item.id} href={item.href} target={item.target} className="hover:text-white">
                            {item.label}
                        </FrontendLink>
                    ))}
                    <LanguagePicker className="hover:text-white" />
                </div>
            </div>
        </div>
    );
}

function SearchForm({ categories, className = "" }) {
    const t = useStoreText();
    const navigate = useNavigate();
    const [term, setTerm] = useState("");
    const [category, setCategory] = useState("");

    const submit = (event) => {
        event.preventDefault();
        const params = new URLSearchParams();
        if (term.trim()) params.set("search", term.trim());
        if (category) params.set("category", category);
        navigate(`/products${params.toString() ? `?${params}` : ""}`);
    };

    return (
        <form onSubmit={submit} role="search"
            className={`flex h-11 items-center overflow-hidden rounded-full border-2 border-[var(--theme-primary,#2563eb)] bg-white ${className}`}>
            <select value={category} onChange={(event) => setCategory(event.target.value)} aria-label={t("Search in department")}
                className="hidden h-full max-w-44 border-0 border-r border-slate-200 bg-slate-50 pl-4 pr-8 text-xs font-semibold text-slate-700 focus:ring-0 lg:block">
                <option value="">{t("All Departments")}</option>
                {categories.map((item) => <option key={item.id} value={item.slug}>{item.name}</option>)}
            </select>
            <input type="search" value={term} onChange={(event) => setTerm(event.target.value)}
                placeholder={t("Search products, brands and categories…")} aria-label={t("Search products")} enterKeyHint="search"
                className="h-full min-w-0 flex-1 border-0 bg-transparent px-4 text-[15px] sm:text-sm text-slate-800 placeholder:text-slate-400 focus:ring-0" />
            <button type="submit" className={`${PRIMARY} mr-1 inline-flex h-9 items-center gap-2 rounded-full px-5 text-sm font-bold text-white hover:opacity-90`}>
                <Search size={16} /> <span className="hidden sm:inline">{t("Search")}</span>
            </button>
        </form>
    );
}

/** Light/dark switch. `withLabel` shows the text too (menu drawer). */
function ColorModeToggle({ withLabel = false }) {
    const t = useStoreText();
    const { dark, toggle } = useColorMode();
    const label = dark ? t("Light mode") : t("Dark mode");
    const Icon = dark ? Sun : Moon;

    return (
        <button type="button" onClick={toggle} aria-label={label} title={label}
            className={withLabel
                ? "inline-flex items-center gap-2 rounded-full border border-slate-200 px-3 py-1.5 text-sm font-semibold text-slate-700 active:scale-95"
                : "grid h-10 w-10 place-items-center rounded-full text-slate-700 hover:bg-slate-100 active:scale-90"}>
            <Icon size={withLabel ? 16 : 20} />
            {withLabel ? label : null}
        </button>
    );
}

function HeaderIconLink({ to, label, count, children }) {
    return (
        <Link to={to} aria-label={label} className="relative grid h-10 w-10 place-items-center rounded-full text-slate-700 hover:bg-slate-100 hover:text-[var(--theme-primary,#2563eb)]">
            {children}
            {count > 0 ? (
                <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                    {count > 99 ? "99+" : count}
                </span>
            ) : null}
        </Link>
    );
}

/** "Browse all categories" button with a two-level category menu. */
function CategoryMenu({ categories }) {
    const t = useStoreText();
    const [open, setOpen] = useState(false);
    const ref = useRef(null);

    useEffect(() => {
        const close = (event) => ref.current && !ref.current.contains(event.target) && setOpen(false);
        document.addEventListener("pointerdown", close);

        return () => document.removeEventListener("pointerdown", close);
    }, []);

    return (
        <div ref={ref} className="relative shrink-0">
            <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open}
                className="flex h-12 items-center gap-2.5 bg-black/15 px-5 text-xs font-extrabold uppercase tracking-wide text-white hover:bg-black/25">
                <LayoutGrid size={17} /> {t("Browse all categories")} <ChevronDown size={15} className={`transition ${open ? "rotate-180" : ""}`} />
            </button>
            {open ? (
                <div className="absolute left-0 top-full z-[70] w-72 rounded-b-xl border border-slate-200 bg-white py-2 shadow-2xl">
                    {categories.length === 0 ? <p className="px-4 py-3 text-sm text-slate-500">{t("No categories yet.")}</p> : null}
                    {categories.map((category) => {
                        const Icon = storeIcon(category.icon);

                        return (
                            <div key={category.id} className="group/item relative">
                                <Link to={`/products?category=${encodeURIComponent(category.slug)}`} onClick={() => setOpen(false)}
                                    className="flex items-center gap-3 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-blue-50 hover:text-[var(--theme-primary,#2563eb)]">
                                    <Icon size={17} className="text-slate-400" /> <span className="flex-1">{category.name}</span>
                                    {category.children.length ? <ChevronDown size={14} className="-rotate-90 text-slate-400" /> : null}
                                </Link>
                                {category.children.length ? (
                                    <div className="invisible absolute left-full top-0 w-60 rounded-xl border border-slate-200 bg-white py-2 opacity-0 shadow-xl transition group-hover/item:visible group-hover/item:opacity-100">
                                        {category.children.map((child) => (
                                            <Link key={child.id} to={`/products?category=${encodeURIComponent(child.slug)}`} onClick={() => setOpen(false)}
                                                className="block px-4 py-2 text-sm text-slate-600 hover:bg-blue-50 hover:text-[var(--theme-primary,#2563eb)]">
                                                {child.name}
                                            </Link>
                                        ))}
                                    </div>
                                ) : null}
                            </div>
                        );
                    })}
                    <Link to="/products" onClick={() => setOpen(false)} className="mx-4 mt-2 block border-t border-slate-100 pt-3 text-xs font-bold text-[var(--theme-primary,#2563eb)]">
                        {t("View all products")} →
                    </Link>
                </div>
            ) : null}
        </div>
    );
}

/** Phones: a menu drawer that slides in from the left (links, language, account). */
function MobileDrawer({ open, onClose, menuItems }) {
    const t = useStoreText();
    const { customer, firstName } = useCustomerAccountMenu({ includeModuleSections: false });

    useEffect(() => {
        if (!open) return undefined;
        const previous = document.body.style.overflow;
        document.body.style.overflow = "hidden";

        return () => {
            document.body.style.overflow = previous;
        };
    }, [open]);

    if (!open) return null;

    // Portalled to <body>: inside the sticky header it would sit under the tab bar.
    return createPortal(
        <div className="fixed inset-0 z-[80] lg:hidden" role="dialog" aria-modal="true" aria-label={t("Menu")}>
            <button type="button" aria-label={t("Close")} onClick={onClose} className="absolute inset-0 bg-slate-950/50 animate-in fade-in duration-200" />
            <nav className="absolute inset-y-0 left-0 flex w-[84%] max-w-sm flex-col bg-white pt-[env(safe-area-inset-top)] shadow-2xl animate-in slide-in-from-left duration-300">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                    <FrontendLogoLink title="Home" logoClassName="h-8 w-auto" className="min-w-0 text-base font-extrabold text-slate-900" />
                    <button type="button" onClick={onClose} aria-label={t("Close")} className="grid h-9 w-9 place-items-center rounded-full bg-slate-100 text-slate-600 active:scale-95">
                        <X size={18} />
                    </button>
                </div>
                {/* Guests sign in from the account icon in the header, so the drawer only greets signed-in customers. */}
                {customer ? (
                    <div className="border-b border-slate-100 p-4">
                        <Link to="/account" onClick={onClose} className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3 active:scale-[0.98]">
                            <span className="grid h-11 w-11 place-items-center rounded-full bg-[var(--theme-primary,#2563eb)] text-white"><UserRound size={20} /></span>
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-extrabold text-slate-900">{t("Hi, {name}", { name: firstName || customer.name || "" })}</span>
                                <span className="block text-xs text-slate-500">{t("My account")}</span>
                            </span>
                            <ChevronRight size={16} className="text-slate-300" />
                        </Link>
                    </div>
                ) : null}
                <div className="flex-1 overflow-y-auto overscroll-contain px-2 py-2">
                    {menuItems.map((link) => (
                        <FrontendLink key={link.id} href={link.href} target={link.target} onClick={onClose}
                            className="flex items-center justify-between rounded-xl px-3 py-3 text-[15px] font-semibold text-slate-800 active:bg-slate-100">
                            {link.label} <ChevronRight size={16} className="text-slate-300" />
                        </FrontendLink>
                    ))}
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-sm font-semibold text-slate-600">
                    <LanguagePicker />
                    <ColorModeToggle withLabel />
                </div>
            </nav>
        </div>,
        document.body,
    );
}

export default function DefaultHeader() {
    const t = useStoreText();
    const [open, setOpen] = useState(false);
    const [cartOpen, setCartOpen] = useState(false);
    const closeCart = useCallback(() => setCartOpen(false), []);
    const { pathname } = useLocation();
    const menuItems = useFrontendMenu("header_primary");
    const topItems = useFrontendMenu("header_top");
    const { categories } = useStorefrontCatalog();
    const cart = useStorefrontCart();
    const wishlistCount = useWishlistCount();

    useEffect(() => setOpen(false), [pathname]);

    // Wide screens: after "Add to cart" the mini cart slides in. Phones keep the page's own toast.
    useEffect(() => {
        const openAfterAdd = (event) => event.detail?.added && isWideScreen() && setCartOpen(true);
        window.addEventListener("ecommerce:cart-updated", openAfterAdd);
        return () => window.removeEventListener("ecommerce:cart-updated", openAfterAdd);
    }, []);

    return (
        // Phones: the header sticks 3rem above the top, so the logo row scrolls away and the
        // search bar stays pinned, like an app. Pure CSS, no scroll listener.
        <header className="sticky top-[-3rem] z-50 bg-white pt-[env(safe-area-inset-top)] shadow-[0_1px_0_rgba(15,23,42,0.08)] md:top-0">
            <TopBar items={topItems} />

            {/* One row for every device: on phones the search wraps onto its own full-width line. */}
            <div className="mx-auto flex max-w-[var(--theme-container,1320px)] flex-wrap items-center gap-x-2 gap-y-2.5 px-4 pb-3 pt-2 sm:px-5 lg:flex-nowrap lg:gap-6 lg:py-3.5">
                <button type="button" onClick={() => setOpen(true)} aria-expanded={open} aria-label={t("Open menu")}
                    className="-ml-1.5 grid h-10 w-10 shrink-0 place-items-center rounded-full text-slate-700 active:bg-slate-100 lg:hidden">
                    <Menu size={22} />
                </button>
                <FrontendLogoLink title="Home" logoClassName="h-8 w-auto sm:h-10" className="min-w-0 shrink text-lg font-extrabold text-slate-900" />
                <SearchForm categories={categories} className="order-last basis-full lg:order-none lg:flex-1 lg:basis-auto" />
                <div className="ml-auto flex items-center gap-1 lg:ml-0">
                    {/* Phones have no room for it here; the menu drawer has the same switch. */}
                    <span className="hidden sm:contents"><ColorModeToggle /></span>
                    <CustomerHeaderBell />
                    {/* Phones: cart and account icons sit in the top row, like the desktop header. */}
                    <span className="flex items-center lg:hidden">
                        <HeaderIconLink to="/cart" label={t("Cart")} count={cart.count}><ShoppingCart size={21} /></HeaderIconLink>
                        <Link to="/account" aria-label={t("Account")} className="ml-1 grid h-9 w-9 place-items-center rounded-full border border-[var(--theme-border,#e2e8f0)] bg-[color-mix(in_srgb,var(--theme-primary,#2563eb)_8%,white)] text-[var(--theme-primary,#2563eb)] active:scale-95">
                            <UserRound size={18} strokeWidth={2.2} />
                        </Link>
                    </span>
                    <span className="hidden lg:inline-flex">
                        <HeaderIconLink to="/account/wishlist" label={t("Wishlist")} count={wishlistCount}><Heart size={21} /></HeaderIconLink>
                    </span>
                    <Link to="/cart" aria-label={t("Cart")} onClick={(event) => { event.preventDefault(); setCartOpen(true); }}
                        className="hidden items-center gap-2.5 rounded-full py-1 pl-1 pr-2 hover:bg-slate-100 lg:flex">
                        <span className={`${PRIMARY} relative grid h-10 w-10 place-items-center rounded-full text-white`}>
                            <ShoppingCart size={19} />
                            <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full border-2 border-white bg-rose-500 px-1 text-[10px] font-bold">
                                {cart.count > 99 ? "99+" : cart.count}
                            </span>
                        </span>
                        <span className="hidden text-left leading-tight xl:block">
                            <span className="block text-[11px] font-medium text-slate-500">{t("My cart")}</span>
                            <span className="block text-sm font-extrabold text-slate-900">{formatCurrency(cart.subtotal, cart.currency)}</span>
                        </span>
                    </Link>
                    {/* Account always sits at the far right. */}
                    <CustomerAccountActions className="hidden lg:flex" />
                </div>
            </div>

            <div className={`${PRIMARY} hidden lg:block`}>
                <div className="mx-auto flex max-w-[var(--theme-container,1320px)] items-center gap-2 px-5">
                    <CategoryMenu categories={categories} />
                    <nav aria-label={t("Primary navigation")} className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                        {menuItems.map((link) => (
                            <FrontendLink key={link.id} href={link.href} target={link.target}
                                className="whitespace-nowrap rounded-md px-3.5 py-3 text-[13px] font-bold text-white/90 hover:bg-white/10 hover:text-white">
                                {link.label}
                            </FrontendLink>
                        ))}
                    </nav>
                </div>
            </div>

            <MobileDrawer open={open} onClose={() => setOpen(false)} menuItems={menuItems} />
            {cartOpen ? <Suspense fallback={null}><CartDrawer onClose={closeCart} /></Suspense> : null}
        </header>
    );
}
