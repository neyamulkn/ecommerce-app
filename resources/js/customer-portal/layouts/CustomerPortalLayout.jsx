import { LogOut, MailWarning } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";


import CustomerAvatar from "../components/CustomerAvatar";
import { portalIcon } from "../components/portalIcons";
import { useCustomerAuth } from "../context/CustomerAuthContext";
import { buildPortalNavigation } from "../routes";
import { customerAccountService } from "../services/customerAccountService";

// The menu card sticks below the site header; a theme publishes its height as --sticky-header-height.
const BELOW_HEADER_SPACED = { top: "calc(var(--sticky-header-height, 4rem) + 1.5rem)" };

/** Phones and tablets: every account section (and Sign out) in a row that scrolls sideways, the active one in view. */
function SectionTabs({ navigation, isActive, pathname, onSignOut }) {
    const rowRef = useRef(null);

    useEffect(() => {
        const row = rowRef.current;
        const active = row?.querySelector("[data-active='true']");

        if (active) row.scrollLeft = active.offsetLeft - (row.clientWidth - active.offsetWidth) / 2;
    }, [pathname, navigation]);

    return (
        <nav ref={rowRef} className="relative -mx-3 mb-5 flex gap-2 overflow-x-auto px-3 py-0.5 [scrollbar-width:none] lg:hidden [&::-webkit-scrollbar]:hidden" aria-label="Account sections">
            {navigation.map((item) => {
                const Icon = portalIcon(item.icon);
                const active = isActive(item);

                return (
                    <NavLink
                        key={item.path}
                        to={item.path}
                        end={item.end}
                        title={item.label}
                        data-active={active}
                        className={`inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-medium ring-1 transition ${active ? "bg-blue-600 text-white ring-blue-600" : "bg-white text-slate-600 ring-slate-200"}`}
                    >
                        <Icon size={16} strokeWidth={1.75} />
                        {item.label}
                    </NavLink>
                );
            })}
            <button type="button" onClick={onSignOut} title="Sign out" className="inline-flex shrink-0 items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-medium text-rose-600 ring-1 ring-slate-200">
                <LogOut size={16} strokeWidth={1.75} /> Sign out
            </button>
        </nav>
    );
}

/**
 * The signed-in customer's area, under the site header (the site footer is left out on these pages). Desktop: a sticky
 * menu card beside the page. Phones and tablets: the sections in a row of tabs above the page.
 */
export default function CustomerPortalLayout({ moduleRoutes = [] }) {
    const { customer, logout } = useCustomerAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const [verificationMessage, setVerificationMessage] = useState("");
    const [sendingVerification, setSendingVerification] = useState(false);
    const navigation = useMemo(() => buildPortalNavigation(moduleRoutes), [moduleRoutes]);

    const isActive = (item) =>
        item.end
            ? location.pathname === item.path
            : location.pathname === item.path || location.pathname.startsWith(`${item.path}/`) || Boolean(item.match?.test(location.pathname));
    const page = navigation.find((item) => location.pathname === item.path) || navigation.find(isActive);
    const onOverview = location.pathname === "/account" || location.pathname === "/account/";
    const pageTitle = onOverview ? "My account" : page?.label || "Account";

    const signOut = async () => {
        await logout();
        navigate("/login", { replace: true });
    };

    const resendVerification = async () => {
        setSendingVerification(true);
        try {
            const response = await customerAccountService.resendEmailVerification();
            setVerificationMessage(response.message);
        } catch {
            setVerificationMessage("Unable to send the verification email. Please try again.");
        } finally {
            setSendingVerification(false);
        }
    };

    return (
        <div className="customer-portal min-h-[calc(100svh-4rem)] bg-white text-slate-900">
            <div className="mx-auto w-full px-3 pb-10 pt-4 min-[576px]:max-w-[540px] min-[768px]:max-w-[720px] min-[992px]:max-w-[960px] lg:grid lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start lg:gap-6 lg:pb-16 lg:pt-8 min-[1200px]:max-w-[1140px] min-[1200px]:grid-cols-[calc(25%-18px)_minmax(0,1fr)] min-[1400px]:max-w-[1320px]">
                {/* Desktop menu card */}
                <aside className="hidden lg:sticky lg:block" style={BELOW_HEADER_SPACED}>
                    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                        <div className="flex items-center gap-3 border-b border-slate-100 p-5">
                            <CustomerAvatar customer={customer} className="size-12 text-sm" />
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-[15px] font-bold text-slate-900">{customer?.name}</span>
                                <span className="block truncate text-xs text-slate-500">{customer?.email}</span>
                            </span>
                        </div>
                        <nav className="space-y-1 p-3" aria-label="Account">
                            {navigation.map((item) => {
                                const Icon = portalIcon(item.icon);
                                return (
                                    <NavLink
                                        key={item.path}
                                        to={item.path}
                                        end={item.end}
                                        title={item.label}
                                        className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${isActive(item) ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-blue-50 hover:text-blue-700"}`}
                                    >
                                        <Icon size={19} strokeWidth={1.75} />
                                        <span className="flex-1">{item.label}</span>
                                    </NavLink>
                                );
                            })}
                        </nav>
                        <div className="border-t border-slate-100 p-3">
                            <button
                                type="button"
                                onClick={signOut}
                                title="Sign out"
                                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-rose-600 transition hover:bg-rose-50"
                            >
                                <LogOut size={18} strokeWidth={1.75} /> Sign out
                            </button>
                        </div>
                    </div>
                </aside>

                <div className="mx-auto min-w-0 max-w-3xl lg:mx-0 lg:max-w-none">
                    {/* The Overview greets the customer by name, so its title is for screen readers only. */}
                    <h1 className={onOverview ? "sr-only" : "mb-3 truncate text-2xl font-bold text-slate-900"}>{pageTitle}</h1>
                    <SectionTabs navigation={navigation} isActive={isActive} pathname={location.pathname} onSignOut={signOut} />

                    {customer?.email_verification_required && !customer?.email_verified ? (
                        <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex items-start gap-2 text-amber-900">
                                <MailWarning size={18} className="mt-0.5 shrink-0" />
                                <span>{verificationMessage || "Verify your email address to keep your account secure."}</span>
                            </div>
                            <button
                                type="button"
                                onClick={resendVerification}
                                disabled={sendingVerification}
                                className="shrink-0 rounded-lg border border-amber-300 bg-white px-3 py-2 font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
                            >
                                {sendingVerification ? "Sending..." : "Send verification email"}
                            </button>
                        </div>
                    ) : null}

                    {/* The site layout already renders <main>. */}
                    <div>
                        <Outlet />
                    </div>
                </div>
            </div>
        </div>
    );
}
