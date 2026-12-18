import { ArrowLeft, ArrowRight, Eye, EyeOff, LockKeyhole, Mail } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";

import api from "@backend/api/axios";
import PageTitle from "@backend/components/PageTitle";
import { useAuth } from "@backend/contexts/AuthContext";
import { useSiteSetting } from "@backend/helpers/SiteSettings";
import { clearAdminSessionCache } from "@backend/lib/adminSession";
import { ROUTES } from "@backend/lib/routes";

export default function PasswordRecovery() {
    const adminLogo = useSiteSetting("branding_settings.admin_logo", "");
    const mainLogo = useSiteSetting("branding_settings.main_logo", "");
    const siteName = useSiteSetting("site_settings.site_name", "");
    const logo = adminLogo || mainLogo || "/assets/images/logo/main-logo.svg";
    const brandName = siteName || globalThis.__ADMIN_SITE_NAME__ || "Ecommerce Admin";
    const { token } = useParams();
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const { setUser } = useAuth();
    const isReset = Boolean(token);
    const linkedEmail = searchParams.get("email") || "";
    const [email, setEmail] = useState(linkedEmail);
    const [password, setPassword] = useState("");
    const [confirmation, setConfirmation] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [errors, setErrors] = useState({});
    const [success, setSuccess] = useState("");
    const [submitting, setSubmitting] = useState(false);

    const submit = async (event) => {
        event.preventDefault();

        const nextErrors = {};
        if (!email.trim()) {
            nextErrors.email = ["Email is required."];
        }
        if (isReset && password.length < 6) {
            nextErrors.password = ["Use at least 6 characters."];
        }
        if (isReset && password !== confirmation) {
            nextErrors.password_confirmation = ["Passwords do not match."];
        }
        if (Object.keys(nextErrors).length > 0) {
            setErrors(nextErrors);
            return;
        }

        setErrors({});
        setSubmitting(true);

        try {
            const endpoint = isReset ? "/reset-password" : "/forgot-password";
            const payload = isReset
                ? { email: email.trim(), token, password, password_confirmation: confirmation }
                : { email: email.trim() };
            const response = await api.post(endpoint, payload);
            if (isReset) {
                clearAdminSessionCache();
                setUser(null);
                navigate(ROUTES.login, {
                    replace: true,
                    state: { passwordReset: true },
                });
                return;
            }
            setSuccess(response.data?.message || (isReset
                ? "Password reset successfully. You can now sign in."
                : "If an active administrator account uses this email, a reset link has been sent."));
        } catch (error) {
            const serverErrors = error.response?.data?.errors || {};
            setErrors({
                ...serverErrors,
                general: serverErrors.token?.[0]
                    || error.response?.data?.message
                    || "Something went wrong. Please try again.",
            });
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#f3f8fe] px-5 py-10 text-slate-900">
            <PageTitle>{isReset ? "Reset Password" : "Forgot Password"}</PageTitle>
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_70%,#d9ebff_0,transparent_42%)]" aria-hidden="true" />
            <img
                src="/assets/images/login/travel-illustration.png"
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute right-[-80px] bottom-[-80px] hidden h-[500px] w-auto opacity-15 lg:block"
                width="700"
                height="765"
                loading="lazy"
            />
            <div className="relative w-full max-w-[460px]">
                <Link to={ROUTES.login} className="mb-8 inline-block" title="Return to administrator login">
                    <img
                        src={logo}
                        alt={brandName}
                        className="h-auto w-[190px]"
                        width="260"
                        height="54"
                    />
                </Link>
                <div className="rounded-2xl border border-[#e2ecf6] bg-white px-6 py-9 shadow-[0_18px_55px_rgba(29,83,134,0.1)] sm:px-10 sm:py-11">
                    <div className="mb-7">
                        <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-[#0868df]">
                            {isReset ? <LockKeyhole className="h-5 w-5" aria-hidden="true" /> : <Mail className="h-5 w-5" aria-hidden="true" />}
                        </div>
                        <h1 className="text-2xl font-bold tracking-tight text-[#0c2340] sm:text-3xl">
                            {isReset ? "Set a new password" : "Forgot your password?"}
                        </h1>
                        <p className="mt-2 text-sm leading-6 text-slate-500">
                            {isReset
                                ? `Choose a new password for your ${brandName} administrator account.`
                                : "Enter your administrator email and we’ll send you a reset link."}
                        </p>
                    </div>

                    {success ? (
                        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm leading-6 text-emerald-800">
                            {success}
                        </div>
                    ) : (
                        <form onSubmit={submit} noValidate>
                            {errors.general && (
                                <div role="alert" className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                                    {errors.general}
                                </div>
                            )}
                            {(!isReset || !linkedEmail) && (
                                <>
                                    <label htmlFor="recovery-email" className="mb-2 block text-sm font-semibold text-[#172b4d]">
                                        Email Address
                                    </label>
                                    <div className="flex h-12 items-center gap-3 rounded-lg border border-slate-300 px-3.5 focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-600/10">
                                        <Mail className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                                        <input
                                            id="recovery-email"
                                            type="email"
                                            value={email}
                                            onChange={(event) => { setEmail(event.target.value); setErrors((current) => ({ ...current, email: undefined })); }}
                                            autoComplete="email"
                                            placeholder="you@example.com"
                                            className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none"
                                            aria-invalid={Boolean(errors.email)}
                                        />
                                    </div>
                                    {errors.email?.[0] && <p className="mt-1.5 text-sm text-red-600">{errors.email[0]}</p>}
                                </>
                            )}

                            {isReset && (
                                <div className="mt-5 space-y-5">
                                    <div>
                                        <label htmlFor="recovery-password" className="mb-2 block text-sm font-semibold text-[#172b4d]">
                                            New Password
                                        </label>
                                        <div className="flex h-12 items-center gap-3 rounded-lg border border-slate-300 px-3.5 focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-600/10">
                                            <LockKeyhole className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                                            <input
                                                id="recovery-password"
                                                type={showPassword ? "text" : "password"}
                                                value={password}
                                                onChange={(event) => { setPassword(event.target.value); setErrors((current) => ({ ...current, password: undefined })); }}
                                                autoComplete="new-password"
                                                placeholder="At least 6 characters"
                                                className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none"
                                                aria-invalid={Boolean(errors.password)}
                                            />
                                            <button type="button" onClick={() => setShowPassword((value) => !value)} className="text-slate-500 hover:text-slate-700" aria-label={showPassword ? "Hide password" : "Show password"} title={showPassword ? "Hide password" : "Show password"}>
                                                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                            </button>
                                        </div>
                                        {errors.password?.[0] && <p className="mt-1.5 text-sm text-red-600">{errors.password[0]}</p>}
                                    </div>
                                    <div>
                                        <label htmlFor="recovery-confirmation" className="mb-2 block text-sm font-semibold text-[#172b4d]">
                                            Confirm Password
                                        </label>
                                        <div className="flex h-12 items-center rounded-lg border border-slate-300 px-3.5 focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-600/10">
                                            <input
                                                id="recovery-confirmation"
                                                type={showPassword ? "text" : "password"}
                                                value={confirmation}
                                                onChange={(event) => { setConfirmation(event.target.value); setErrors((current) => ({ ...current, password_confirmation: undefined })); }}
                                                autoComplete="new-password"
                                                placeholder="Repeat your new password"
                                                className="h-full w-full bg-transparent text-sm outline-none"
                                                aria-invalid={Boolean(errors.password_confirmation)}
                                            />
                                        </div>
                                        {errors.password_confirmation?.[0] && <p className="mt-1.5 text-sm text-red-600">{errors.password_confirmation[0]}</p>}
                                    </div>
                                </div>
                            )}

                            <button
                                type="submit"
                                disabled={submitting}
                                className="mt-7 flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#0868df] px-4 text-sm font-bold text-white transition-colors hover:bg-[#0757bd] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                {submitting ? "Please wait..." : isReset ? "Reset password" : "Send reset link"}
                                {!submitting && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
                            </button>
                        </form>
                    )}

                    <Link to={ROUTES.login} className="mt-7 inline-flex items-center gap-2 text-sm font-semibold text-[#0868df] hover:underline" title="Back to administrator login">
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        Back to sign in
                    </Link>
                </div>
            </div>
        </main>
    );
}
