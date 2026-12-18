import { ChevronDown, Facebook, Instagram, Linkedin, Loader2, Mail, Music2, PhoneCall, QrCode, Send, Smartphone, Star, Twitter, Youtube } from "lucide-react";
import { useEffect, useState } from "react";

import FrontendLink from "@frontend/components/navigation/FrontendLink";
import useStoreText from "@frontend/hooks/useStoreText";
import { subscribeToNewsletter } from "@frontend/services/newsletterService";

const SOCIAL_ICONS = { facebook: Facebook, instagram: Instagram, youtube: Youtube, x: Twitter, linkedin: Linkedin, tiktok: Music2 };
const menuRequests = new Map();

/** A Menu Builder menu's top-level links, by id (the same public endpoint the Menu widget uses). */
function useMenuLinks(menuId) {
    const [links, setLinks] = useState([]);

    useEffect(() => {
        if (!menuId) return undefined;
        let active = true;
        const key = String(menuId);
        if (!menuRequests.has(key)) {
            menuRequests.set(key, fetch(`/api/v1/menus/id/${encodeURIComponent(key)}`, { headers: { Accept: "application/json" } })
                .then((response) => (response.ok ? response.json() : null))
                .then((payload) => (payload?.data?.items || payload?.items || []).map((item) => ({
                    id: item.id,
                    label: item.title || item.label,
                    href: item.url || item.href || "#",
                    target: item.target === "_blank" ? "_blank" : undefined,
                })))
                .catch(() => {
                    menuRequests.delete(key);

                    return [];
                }));
        }
        menuRequests.get(key).then((items) => active && setLinks(items));

        return () => {
            active = false;
        };
    }, [menuId]);

    return links;
}

/** A menu column; on phones it folds into an accordion row. */
function LinkColumn({ title, menu }) {
    const links = useMenuLinks(menu);
    const [open, setOpen] = useState(false);

    return (
        <div className="border-b border-white/10 sm:border-0">
            <h3>
                <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open}
                    className="flex w-full items-center justify-between py-4 text-left text-sm font-extrabold text-white sm:pointer-events-none sm:py-0">
                    {title} <ChevronDown size={16} className={`text-slate-500 transition sm:hidden ${open ? "rotate-180" : ""}`} />
                </button>
            </h3>
            <ul className={`space-y-3 pb-4 sm:mt-4 sm:block sm:space-y-2.5 sm:pb-0 ${open ? "block" : "hidden"}`}>
                {links.map((link) => (
                    <li key={link.id}>
                        <FrontendLink href={link.href} target={link.target} className="text-[13px] text-slate-400 transition hover:text-white">{link.label}</FrontendLink>
                    </li>
                ))}
            </ul>
        </div>
    );
}

function NewsletterBand({ data }) {
    const t = useStoreText();
    const [status, setStatus] = useState({ state: "idle", message: "" });

    const submit = async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        setStatus({ state: "busy", message: "" });
        try {
            await subscribeToNewsletter({ email: form.get("email"), website: form.get("website") });
            event.target.reset();
            setStatus({ state: "done", message: data.newsletterSuccess || t("Thanks for subscribing!") });
        } catch (failure) {
            const errors = failure.response?.data?.errors;
            setStatus({ state: "error", message: errors ? Object.values(errors).flat().join(" ") : failure.response?.data?.message || t("Unable to subscribe. Please try again.") });
        }
    };

    return (
        <div className="border-b border-white/10">
            <div className="mx-auto grid max-w-[var(--theme-container,1320px)] items-center gap-5 px-4 py-8 sm:px-5 sm:py-10 lg:grid-cols-[1fr_auto]">
                <div>
                    {data.newsletterEyebrow ? <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">{data.newsletterEyebrow}</p> : null}
                    <h2 className="mt-1 text-lg font-extrabold leading-snug text-white sm:text-2xl">{data.newsletterTitle}</h2>
                    {data.newsletterText ? <p className="mt-1 text-[13px] text-slate-400">{data.newsletterText}</p> : null}
                </div>
                <form onSubmit={submit} className="w-full lg:w-[460px]">
                    <div className="flex h-12 overflow-hidden rounded-xl border border-white/15 bg-white/5 focus-within:border-white/40">
                        <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
                        <input type="email" name="email" required placeholder={data.newsletterPlaceholder || t("Enter your email address")} aria-label={t("Email address")}
                            className="min-w-0 flex-1 border-0 bg-transparent px-4 text-[15px] text-white sm:text-sm placeholder:text-slate-500 focus:ring-0" />
                        <button type="submit" disabled={status.state === "busy"}
                            className="m-1 inline-flex items-center gap-2 rounded-lg bg-[var(--theme-primary,#2563eb)] px-4 text-xs active:scale-95 sm:px-5 font-extrabold uppercase tracking-wide text-white hover:opacity-90 disabled:opacity-70">
                            {status.state === "busy" ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
                            {data.newsletterButton || t("Subscribe")}
                        </button>
                    </div>
                    {status.message ? <p className={`mt-2 text-xs ${status.state === "error" ? "text-rose-300" : "text-emerald-300"}`}>{status.message}</p> : null}
                </form>
            </div>
        </div>
    );
}

/** Site footer for the default storefront: newsletter band, link columns, app block, social links and a bottom bar. */
export default function StoreFooter({ data = {} }) {
    const t = useStoreText();
    const columns = (Array.isArray(data.columns) ? data.columns : []).filter((column) => column?.title).slice(0, 4);
    const socials = (Array.isArray(data.socials) ? data.socials : []).filter((social) => social?.url);
    const bottomLinks = useMenuLinks(data.bottomMenu);
    const payments = String(data.paymentLabels || "").split(",").map((label) => label.trim()).filter(Boolean);
    const copyright = String(data.copyright || "").replace("{year}", String(new Date().getFullYear()));

    return (
        <div className="bg-slate-950 text-slate-300">
            {data.newsletterTitle ? <NewsletterBand data={data} /> : null}

            <div className="mx-auto grid max-w-[var(--theme-container,1320px)] gap-x-10 px-4 pb-8 pt-2 sm:grid-cols-2 sm:gap-y-10 sm:px-5 sm:py-12 lg:grid-cols-[repeat(3,minmax(0,1fr))_1.2fr_1.2fr]">
                {columns.map((column, index) => <LinkColumn key={`${column.title}-${index}`} title={column.title} menu={column.menu} />)}

                {data.appTitle ? (
                    <div className="pt-7 sm:pt-0">
                        <h3 className="text-sm font-extrabold text-white">{data.appTitle}</h3>
                        {data.appText ? <p className="mt-4 text-[13px] leading-5 text-slate-400">{data.appText}</p> : null}
                        <FrontendLink href={data.appLink || "#"} className="mt-4 flex w-fit items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-3 hover:border-white/25">
                            <span className="grid h-12 w-12 place-items-center rounded-lg bg-white text-slate-950"><QrCode size={30} /></span>
                            <span>
                                <span className="flex items-center gap-1.5 text-xs font-bold text-white"><Smartphone size={14} /> {data.appBadge || t("iOS & Android")}</span>
                                {data.appRating ? <span className="mt-1 flex items-center gap-1 text-[11px] text-slate-400"><Star size={12} className="fill-amber-400 text-amber-400" /> {data.appRating}</span> : null}
                            </span>
                        </FrontendLink>
                    </div>
                ) : null}

                <div className="pt-7 sm:pt-0">
                    <h3 className="text-sm font-extrabold text-white">{data.socialTitle || t("Connect with us")}</h3>
                    {socials.length ? (
                        <div className="mt-4 flex flex-wrap gap-2">
                            {socials.map((social, index) => {
                                const Icon = SOCIAL_ICONS[social.network] || Mail;

                                return (
                                    <a key={`${social.network}-${index}`} href={social.url} target="_blank" rel="noopener noreferrer" aria-label={social.network}
                                        className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-white transition active:scale-90 hover:bg-[var(--theme-primary,#2563eb)]">
                                        <Icon size={16} />
                                    </a>
                                );
                            })}
                        </div>
                    ) : null}
                    {data.hotline ? (
                        <div className="mt-5">
                            <p className="text-[11px] text-slate-500">{data.hotlineLabel || t("Customer support")}</p>
                            <a href={`tel:${data.hotline.replace(/[^\d+]/g, "")}`} className="mt-1 flex items-center gap-2 text-base font-extrabold text-white">
                                <PhoneCall size={16} className="text-[var(--theme-primary,#60a5fa)]" /> {data.hotline}
                            </a>
                            {data.email ? <a href={`mailto:${data.email}`} className="mt-1 block text-xs text-slate-400 hover:text-white">{data.email}</a> : null}
                        </div>
                    ) : null}
                </div>
            </div>

            <div className="border-t border-white/10">
                <div className="mx-auto flex max-w-[var(--theme-container,1320px)] flex-col-reverse gap-4 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-5">
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                        {copyright ? <span>{copyright}</span> : null}
                        {bottomLinks.map((link) => (
                            <FrontendLink key={link.id} href={link.href} target={link.target} className="hover:text-white">{link.label}</FrontendLink>
                        ))}
                    </div>
                    {payments.length ? (
                        <div className="flex flex-wrap gap-1.5">
                            {payments.map((label) => <span key={label} className="rounded bg-white px-2 py-1 text-[10px] font-extrabold text-slate-800">{label}</span>)}
                        </div>
                    ) : null}
                </div>
            </div>
        </div>
    );
}
