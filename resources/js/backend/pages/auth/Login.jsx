import {
    ArrowLeft,
    ArrowRight,
    Package,
    Eye,
    EyeOff,
    ShoppingBag,
    LockKeyhole,
    Mail,
    Truck,
    UsersRound,
} from "lucide-react";
import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import api, { prepareAdminSession } from "@backend/api/axios";
import PageTitle from "@backend/components/PageTitle";
import { useAuth } from "@backend/contexts/AuthContext";
import { useTranslate } from "@backend/contexts/BackendTranslationContext";
import { useSiteSetting } from "@backend/helpers/SiteSettings";
import { saveAdminSession } from "@backend/lib/adminSession";
import { ROUTES } from "@backend/lib/routes";
import { toastNotify } from "@backend/utils/toast";

export default function Login({ initialMode = "login" }) {
    const t = useTranslate();
    const adminLogo = useSiteSetting("branding_settings.admin_logo", "");
    const mainLogo = useSiteSetting("branding_settings.main_logo", "");
    const siteName = useSiteSetting("site_settings.site_name", "");
    const siteTagline = useSiteSetting("site_settings.site_tagline", "");
    const logo = adminLogo || mainLogo || "/assets/images/logo/main-logo.svg";
    const brandName = siteName || globalThis.__ADMIN_SITE_NAME__ || "Ecommerce Admin";
    const [mode, setMode] = useState(initialMode);
    const [formData, setFormData] = useState({ email: "", password: "" });
    const [errors, setErrors] = useState({});
    const [loading, setLoading] = useState(false);
    const [recoverySent, setRecoverySent] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [rememberMe, setRememberMe] = useState(false);

    const { setUser } = useAuth();
    const location = useLocation();
    const navigate = useNavigate();

    const handleFormData = (event) => {
        const { name, value } = event.target;
        setFormData((state) => ({ ...state, [name]: value }));
        setErrors((state) => ({ ...state, [name]: "" }));
    };

    const validateEmail = () => {
        const email = formData.email.trim();

        if (!email) {
            return [t("login_email_required", "Email is required")];
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return [t("email_invalid", "Please enter a valid email address.")];
        }

        return null;
    };

    const handleLogin = async (event) => {
        event.preventDefault();

        const validationErrors = {};
        const emailErrors = validateEmail();
        if (emailErrors) {
            validationErrors.email = emailErrors;
        }
        if (!formData.password || formData.password.length < 6) {
            validationErrors.password = [
                t("login_password_min_length", "Password must be at least 6 characters"),
            ];
        }

        if (Object.keys(validationErrors).length > 0) {
            setErrors(validationErrors);
            return;
        }

        setErrors({});
        setLoading(true);

        try {
            await prepareAdminSession();
            const response = await api.post("/login", {
                ...formData,
                email: formData.email.trim(),
                remember: rememberMe,
            });

            if (response.data.status === true) {
                const authenticatedUser = response.data.data;
                const permissionKeys = authenticatedUser?.permission_keys || [];
                const canViewDashboard =
                    authenticatedUser?.is_super_admin ||
                    permissionKeys.includes("*") ||
                    permissionKeys.includes("admin");

                saveAdminSession(response.data.token, authenticatedUser);
                setUser(authenticatedUser);
                navigate(canViewDashboard ? ROUTES.dashboard : ROUTES.profile, {
                    replace: true,
                });
                return;
            }

            const message = response.data.message || t("login_failed", "Login failed");
            setErrors({ general: message });
            toastNotify.error(message);
        } catch (error) {
            setErrors(
                error.response?.data?.errors || {
                    general: error.response?.data?.message || t("login_failed", "Login failed"),
                }
            );
        } finally {
            setLoading(false);
        }
    };

    const handleRecovery = async (event) => {
        event.preventDefault();

        const emailErrors = validateEmail();
        if (emailErrors) {
            setErrors({ email: emailErrors });
            return;
        }

        setErrors({});
        setLoading(true);

        try {
            await api.post("/forgot-password", { email: formData.email.trim() });
            setRecoverySent(true);
        } catch (error) {
            setErrors(
                error.response?.data?.errors || {
                    general: error.response?.data?.message || "Unable to send the reset link.",
                }
            );
        } finally {
            setLoading(false);
        }
    };

    const switchMode = (nextMode) => {
        setMode(nextMode);
        setErrors({});
        setRecoverySent(false);
    };

    return (
        <main className="relative isolate min-h-svh overflow-hidden bg-[#edf6fb] text-slate-900">
            <PageTitle>{mode === "forgot" ? "Forgot Password" : "Login"}</PageTitle>
            <img
                src="/assets/images/login/travel-scene-v2.jpg"
                alt=""
                className="pointer-events-none absolute inset-0 -z-20 h-full w-full object-cover object-[58%_center] opacity-75 lg:object-center lg:opacity-90"
                width="1672"
                height="941"
                fetchPriority="high"
                aria-hidden="true"
            />
            <div
                className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgba(243,248,254,0.94)_0%,rgba(243,248,254,0.80)_38%,rgba(243,248,254,0.52)_100%)] lg:bg-[linear-gradient(90deg,rgba(243,248,254,0.96)_0%,rgba(243,248,254,0.86)_27%,rgba(243,248,254,0.30)_56%,rgba(243,248,254,0.12)_100%)]"
                aria-hidden="true"
            />
            <div className="relative mx-auto flex min-h-svh w-full max-w-[1440px] flex-col px-4 py-5 sm:px-8 sm:py-8 lg:px-14 lg:py-10">
                <img
                    src={logo}
                    alt={brandName}
                    className="mb-5 h-auto w-[155px] max-w-full sm:w-[180px] lg:absolute lg:top-10 lg:left-14 lg:mb-0 lg:w-[205px]"
                    width="260"
                    height="54"
                />
                <div className="grid content-start items-start gap-5 lg:min-h-[calc(100svh-5rem)] lg:flex-1 lg:grid-cols-[minmax(0,1.15fr)_minmax(390px,0.85fr)] lg:content-center lg:items-center lg:gap-16 lg:py-16">
                    <section
                        className="relative pb-1 lg:pb-0"
                        aria-label="Ecommerce platform"
                    >
                        <div className="relative z-10 max-w-[540px]">
                            <p className="mb-3 flex items-center gap-3 text-[10px] font-semibold tracking-[0.14em] text-[#386590] uppercase lg:mb-5 lg:text-[11px] lg:tracking-[0.17em]">
                                <span className="h-px w-6 shrink-0 bg-[#0868df]" aria-hidden="true" />
                                {siteTagline || "Ecommerce workspace"}
                            </p>
                            <h1 className="text-[clamp(2rem,8.5vw,3rem)] leading-[1.12] font-bold tracking-[-0.035em] text-[#0c2340] lg:text-[clamp(2.75rem,4vw,3.5rem)]">
                                Run your store.
                                <br />
                                <span className="text-[#0868df]">With confidence.</span>
                            </h1>
                            <p className="mt-4 max-w-[360px] text-[13px] leading-6 text-[#45617b] sm:text-sm lg:mt-6 lg:max-w-[440px] lg:text-base lg:leading-7">
                                Manage products, orders, deliveries and customer relationships
                                from one organized workspace.
                            </p>
                            <div
                                className="mt-6 grid max-w-[380px] grid-cols-4 gap-2 border-t border-[#17385f]/15 pt-5 lg:mt-9 lg:max-w-[480px] lg:gap-4 lg:pt-6"
                                aria-label="Platform features"
                            >
                                {[
                                    { icon: Package, label: "Products", detail: "Catalog & stock" },
                                    { icon: ShoppingBag, label: "Orders", detail: "Sales & payments" },
                                    { icon: Truck, label: "Delivery", detail: "Shipping & returns" },
                                    { icon: UsersRound, label: "Customers", detail: "CRM & follow-ups" },
                                ].map(({ icon: Icon, label, detail }) => (
                                    <div
                                        key={label}
                                        className="flex flex-col items-center gap-2 py-1 text-[11px] text-[#17385f] lg:items-start lg:gap-3 lg:text-sm"
                                    >
                                        <Icon
                                            className="h-5 w-5 shrink-0 text-[#0868df] lg:h-6 lg:w-6"
                                            aria-hidden="true"
                                        />
                                        <div className="space-y-1">
                                            <p className="font-semibold">{label}</p>
                                            <p className="hidden text-[11px] leading-4 text-[#45617b] lg:block">
                                                {detail}
                                            </p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </section>

                    <section className="flex justify-center">
                        <div className="w-full max-w-[480px] rounded-2xl border border-white bg-white px-5 py-7 shadow-[0_24px_70px_rgba(12,35,64,0.16)] sm:px-10 sm:py-11">
                            <form onSubmit={mode === "forgot" ? handleRecovery : handleLogin} noValidate>
                                <div className="mb-6 sm:mb-8">
                                    <h2 className="text-2xl font-bold tracking-tight text-[#0c2340] sm:text-3xl">
                                        {mode === "forgot"
                                            ? "Forgot your password?"
                                            : t("welcome_back", "Welcome back")}
                                    </h2>
                                    <p className="mt-2 text-sm leading-6 text-slate-500">
                                        {mode === "forgot"
                                            ? "Enter your administrator email and we'll send a secure reset link."
                                            : `Sign in to your ${brandName} workspace.`}
                                    </p>
                                </div>

                                {mode === "login" && location.state?.passwordReset && (
                                    <div role="status" className="mb-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm leading-6 text-emerald-800">
                                        Password reset successfully. Sign in with your new password.
                                    </div>
                                )}

                                {mode === "forgot" && recoverySent && (
                                    <div role="status" className="mb-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm leading-6 text-emerald-800">
                                        If an active administrator account uses this email, a reset link has been sent. Please check your inbox and spam folder.
                                    </div>
                                )}

                                {errors.general && (
                                    <div
                                        role="alert"
                                        className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                                    >
                                        {errors.general}
                                    </div>
                                )}

                                <div className="space-y-5">
                                    <div>
                                        <label
                                            htmlFor="login-email"
                                            className="mb-2 block text-sm font-semibold text-[#172b4d]"
                                        >
                                            {t("email_address", "Email Address")}
                                        </label>
                                        <div className="flex h-12 items-center gap-3 rounded-lg border border-slate-300 bg-white px-3.5 transition-colors focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-600/10">
                                            <Mail
                                                className="h-4.5 w-4.5 shrink-0 text-slate-400"
                                                aria-hidden="true"
                                            />
                                            <input
                                                id="login-email"
                                                type="email"
                                                name="email"
                                                value={formData.email}
                                                onChange={handleFormData}
                                                placeholder={t(
                                                    "login_email_example",
                                                    "you@example.com"
                                                )}
                                                className="h-full min-w-0 flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
                                                autoComplete="username"
                                                aria-invalid={Boolean(errors.email)}
                                                aria-describedby={
                                                    errors.email ? "login-email-error" : undefined
                                                }
                                            />
                                        </div>
                                        {errors.email?.[0] && (
                                            <p
                                                id="login-email-error"
                                                className="mt-1.5 text-sm text-red-600"
                                            >
                                                {errors.email[0]}
                                            </p>
                                        )}
                                    </div>

                                    {mode === "login" && <div>
                                        <label
                                            htmlFor="login-password"
                                            className="mb-2 block text-sm font-semibold text-[#172b4d]"
                                        >
                                            {t("password", "Password")}
                                        </label>
                                        <div className="flex h-12 items-center gap-3 rounded-lg border border-slate-300 bg-white px-3.5 transition-colors focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-600/10">
                                            <LockKeyhole
                                                className="h-4.5 w-4.5 shrink-0 text-slate-400"
                                                aria-hidden="true"
                                            />
                                            <input
                                                id="login-password"
                                                type={showPassword ? "text" : "password"}
                                                name="password"
                                                value={formData.password}
                                                onChange={handleFormData}
                                                placeholder={t(
                                                    "login_password_hint",
                                                    "Enter your password"
                                                )}
                                                className="h-full min-w-0 flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
                                                autoComplete="current-password"
                                                aria-invalid={Boolean(errors.password)}
                                                aria-describedby={
                                                    errors.password
                                                        ? "login-password-error"
                                                        : undefined
                                                }
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowPassword((state) => !state)}
                                                className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-blue-600"
                                                aria-label={
                                                    showPassword ? "Hide password" : "Show password"
                                                }
                                                aria-pressed={showPassword}
                                                title={
                                                    showPassword ? "Hide password" : "Show password"
                                                }
                                            >
                                                {showPassword ? (
                                                    <EyeOff className="h-4 w-4" />
                                                ) : (
                                                    <Eye className="h-4 w-4" />
                                                )}
                                            </button>
                                        </div>
                                        {errors.password?.[0] && (
                                            <p
                                                id="login-password-error"
                                                className="mt-1.5 text-sm text-red-600"
                                            >
                                                {errors.password[0]}
                                            </p>
                                        )}
                                    </div>}
                                </div>

                                {mode === "login" && <div className="mt-5 flex items-center justify-between gap-3 text-sm">
                                    <label className="inline-flex cursor-pointer items-center gap-2 text-slate-600">
                                        <input
                                            type="checkbox"
                                            checked={rememberMe}
                                            onChange={(event) => setRememberMe(event.target.checked)}
                                            className="h-4 w-4 rounded border-slate-300 accent-blue-600"
                                        />
                                        {t("remember_me", "Remember me")}
                                    </label>
                                    <button
                                        type="button"
                                        onClick={() => switchMode("forgot")}
                                        className="font-semibold text-[#0868df] hover:text-[#0757bd] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                                        title="Reset your administrator password"
                                    >
                                        Forgot password?
                                    </button>
                                </div>}

                                {!(mode === "forgot" && recoverySent) && <button
                                    type="submit"
                                    disabled={loading}
                                    className="mt-8 flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#0868df] px-4 text-sm font-bold text-white shadow-[0_8px_20px_rgba(8,104,223,0.18)] transition-colors hover:bg-[#0757bd] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                    {loading
                                        ? (mode === "forgot" ? "Sending..." : t("logging_in", "Logging in..."))
                                        : (mode === "forgot" ? "Send reset link" : t("sign_in", "Sign In"))}
                                    {!loading && (
                                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                                    )}
                                </button>}
                                {mode === "forgot" && (
                                    <button
                                        type="button"
                                        onClick={() => switchMode("login")}
                                        className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#0868df] hover:underline"
                                    >
                                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                                        Back to sign in
                                    </button>
                                )}
                            </form>
                        </div>
                    </section>
                </div>
            </div>
        </main>
    );
}
