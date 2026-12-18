import { ChevronDown, Heart, LayoutGrid, Menu, Search, ShoppingCart, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import CustomerAccountActions from "@frontend/components/CustomerAccountActions";
import CustomerHeaderBell from "@frontend/components/CustomerHeaderBell";
import FrontendLink from "@frontend/components/navigation/FrontendLink";
import FrontendLogoLink from "@frontend/components/navigation/FrontendLogoLink";
import { storeIcon } from "@frontend/components/storefront/storeIcons";
import useFrontendMenu from "@frontend/hooks/useFrontendMenu";
import useStorefrontCart from "@frontend/hooks/useStorefrontCart";
import useStorefrontCatalog from "@frontend/hooks/useStorefrontCatalog";
import { useWishlistCount } from "@frontend/hooks/useWishlist";
import { formatCurrency } from "@/shared/utils/currencyFormat";

const PRIMARY = "bg-[var(--theme-primary,#2563eb)]";

/** Promo strip: the "Header Top Bar" menu (Menu Builder), shown above the header on wide screens. */
function TopBar({ items }) {
    if (items.length === 0) return null;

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
                </div>
            </div>
        </div>
    );
}

function SearchForm({ categories, className = "" }) {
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
            <select value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Search in department"
                className="hidden h-full max-w-44 border-0 border-r border-slate-200 bg-slate-50 pl-4 pr-8 text-xs font-semibold text-slate-700 focus:ring-0 lg:block">
                <option value="">All Departments</option>
                {categories.map((item) => <option key={item.id} value={item.slug}>{item.name}</option>)}
            </select>
            <input type="search" value={term} onChange={(event) => setTerm(event.target.value)}
                placeholder="Search products, brands and categories…" aria-label="Search products"
                className="h-full min-w-0 flex-1 border-0 bg-transparent px-4 text-sm text-slate-800 placeholder:text-slate-400 focus:ring-0" />
            <button type="submit" className={`${PRIMARY} mr-1 inline-flex h-9 items-center gap-2 rounded-full px-5 text-sm font-bold text-white hover:opacity-90`}>
                <Search size={16} /> <span className="hidden sm:inline">Search</span>
            </button>
        </form>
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
                <LayoutGrid size={17} /> Browse all categories <ChevronDown size={15} className={`transition ${open ? "rotate-180" : ""}`} />
            </button>
            {open ? (
                <div className="absolute left-0 top-full z-[70] w-72 rounded-b-xl border border-slate-200 bg-white py-2 shadow-2xl">
                    {categories.length === 0 ? <p className="px-4 py-3 text-sm text-slate-500">No categories yet.</p> : null}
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
                        View all products →
                    </Link>
                </div>
            ) : null}
        </div>
    );
}

export default function DefaultHeader() {
    const [open, setOpen] = useState(false);
    const menuItems = useFrontendMenu("header_primary");
    const topItems = useFrontendMenu("header_top");
    const { categories } = useStorefrontCatalog();
    const cart = useStorefrontCart();
    const wishlistCount = useWishlistCount();

    return (
        <header className="sticky top-0 z-50 bg-white shadow-[0_1px_0_rgba(15,23,42,0.08)]">
            <TopBar items={topItems} />

            <div className="mx-auto flex max-w-[var(--theme-container,1320px)] flex-wrap items-center gap-x-3 gap-y-3 px-4 py-3 sm:gap-x-6 sm:px-5 sm:py-3.5">
                <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-label="Toggle navigation"
                    className="grid h-10 w-10 place-items-center rounded-lg border border-slate-200 lg:hidden">
                    {open ? <X size={20} /> : <Menu size={20} />}
                </button>
                <FrontendLogoLink title="Home" logoClassName="h-8 w-auto sm:h-10" className="min-w-0 shrink text-lg font-extrabold text-slate-900" />
                <SearchForm categories={categories} className="order-last w-full md:order-none md:w-auto md:flex-1" />
                <div className="ml-auto flex items-center gap-1 md:ml-0">
                    <CustomerHeaderBell />
                    <CustomerAccountActions className="hidden sm:flex" />
                    <HeaderIconLink to="/account/wishlist" label="Wishlist" count={wishlistCount}><Heart size={21} /></HeaderIconLink>
                    <Link to="/cart" aria-label="Cart" className="flex items-center gap-2.5 rounded-full py-1 pl-1 pr-2 hover:bg-slate-100">
                        <span className={`${PRIMARY} relative grid h-10 w-10 place-items-center rounded-full text-white`}>
                            <ShoppingCart size={19} />
                            <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full border-2 border-white bg-rose-500 px-1 text-[10px] font-bold">
                                {cart.count > 99 ? "99+" : cart.count}
                            </span>
                        </span>
                        <span className="hidden text-left leading-tight xl:block">
                            <span className="block text-[11px] font-medium text-slate-500">My cart</span>
                            <span className="block text-sm font-extrabold text-slate-900">{formatCurrency(cart.subtotal, cart.currency)}</span>
                        </span>
                    </Link>
                </div>
            </div>

            <div className={`${PRIMARY} hidden lg:block`}>
                <div className="mx-auto flex max-w-[var(--theme-container,1320px)] items-center gap-2 px-5">
                    <CategoryMenu categories={categories} />
                    <nav aria-label="Primary navigation" className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                        {menuItems.map((link) => (
                            <FrontendLink key={link.id} href={link.href} target={link.target}
                                className="whitespace-nowrap rounded-md px-3.5 py-3 text-[13px] font-bold text-white/90 hover:bg-white/10 hover:text-white">
                                {link.label}
                            </FrontendLink>
                        ))}
                    </nav>
                </div>
            </div>

            {open ? (
                <nav aria-label="Mobile navigation" className="max-h-[70vh] overflow-y-auto border-t border-slate-200 bg-white px-5 py-3 lg:hidden">
                    <CustomerAccountActions className="mb-2 sm:hidden" />
                    {menuItems.map((link) => (
                        <FrontendLink key={link.id} href={link.href} target={link.target} onClick={() => setOpen(false)}
                            className="block rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                            {link.label}
                        </FrontendLink>
                    ))}
                    {categories.length ? <p className="mt-3 px-3 text-[11px] font-bold uppercase tracking-wide text-slate-400">Categories</p> : null}
                    {categories.map((category) => {
                        const Icon = storeIcon(category.icon);

                        return (
                            <Link key={category.id} to={`/products?category=${encodeURIComponent(category.slug)}`} onClick={() => setOpen(false)}
                                className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-50">
                                <Icon size={16} className="text-slate-400" /> {category.name}
                            </Link>
                        );
                    })}
                </nav>
            ) : null}
        </header>
    );
}
