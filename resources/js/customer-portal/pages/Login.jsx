import { Eye, EyeOff, KeyRound, LockKeyhole, Mail, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";

import { useOptionalFrontendSettings } from "@frontend/context/FrontendSettingsContext";

import CountryPhoneInput from "@components/input/CountryPhoneInput";

import AuthShell from "../components/AuthShell";
import FormField, { inputClass } from "../components/FormField";
import SocialLoginButtons from "../components/SocialLoginButtons";
import { useCustomerAuth } from "../context/CustomerAuthContext";
import { inviteEmail, inviteHash, takeReturnPath } from "../lib/accountInvite";
import { continueAfterCustomerAuth } from "../lib/customerRedirect";
import { customerAccountService } from "../services/customerAccountService";

export default function Login() {
    const [searchParams] = useSearchParams();
    const setupToken = searchParams.get("setup");

    return setupToken ? <SetPassword token={setupToken} /> : <LoginForm />;
}

function LoginForm() {
    const location = useLocation();
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const { establishSession } = useCustomerAuth();
    const registrationOtp = location.state?.registrationOtp || null;
    // From an email link: the customer's email, and the order to go back to (after confirming the email too).
    const invitedEmail = inviteEmail(location.hash);
    const [returnPath] = useState(() => searchParams.get("from") || (searchParams.get("email_verified") === "1" ? takeReturnPath() : null));
    const [form, setForm] = useState({ identifier: invitedEmail, password: "", remember: false });
    const [otpForm, setOtpForm] = useState({
        identifier: registrationOtp?.identifier || invitedEmail,
        code: "",
        delivery_channel: registrationOtp?.deliveryChannel || "",
    });
    const [otpRequested, setOtpRequested] = useState(Boolean(registrationOtp?.sent));
    const [otpDestination, setOtpDestination] = useState(registrationOtp?.destination || "");
    const [cooldown, setCooldown] = useState(Number(registrationOtp?.resendAfter || 0));
    const [loginMode, setLoginMode] = useState(registrationOtp ? "otp" : "password");
    const [errors, setErrors] = useState(
        registrationOtp?.error ? { general: registrationOtp.error } : {}
    );
    const [submitting, setSubmitting] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const socialExchangeStarted = useRef(false);
    const otpCodeInputRef = useRef(null);
    const frontendSettings = useOptionalFrontendSettings();
    const customerPortal = frontendSettings?.settings?.customer_portal || {};
    const registrationEnabled = customerPortal.registration?.enabled !== false;
    const phoneCountry = customerPortal.registration?.phone_country || {};
    const passwordLoginEnabled = customerPortal.authentication?.password_login_enabled !== false;
    const passwordIdentifiers = customerPortal.authentication?.password_identifiers || {
        email: true,
        phone: false,
    };
    const otpLogin = customerPortal.authentication?.otp_login || {};
    const otpCodeLength = Number(otpLogin.code_length || 6);
    const otpLoginEnabled = Boolean(otpLogin.enabled);
    const otpChannels = otpLogin.channels || { email: true, phone: false };
    const phoneOtpDeliveryChannels = otpLogin.phone_delivery_channels || {
        sms: true,
        whatsapp: false,
    };
    const availablePhoneOtpChannels = ["sms", "whatsapp"].filter(
        (channel) => phoneOtpDeliveryChannels[channel]
    );
    const otpUsesEmail = otpForm.identifier.includes("@");
    const selectedOtpDeliveryChannel = otpUsesEmail
        ? "email"
        : otpForm.delivery_channel ||
          (availablePhoneOtpChannels.length === 1 ? availablePhoneOtpChannels[0] : "");
    const socialLogin = customerPortal.authentication?.social_login || {};
    const passwordReset = searchParams.get("password_reset") === "1";
    const verificationSent = searchParams.get("verification_sent") === "1";
    const emailVerified = searchParams.get("email_verified") === "1";
    const approvalPending = searchParams.get("approval_pending") === "1";
    const accountInactive = searchParams.get("account_inactive") === "1";
    const registrationComplete = searchParams.get("registration_complete") === "1";
    const socialError = searchParams.get("social_error") === "1";
    const socialCode = searchParams.get("social_code");

    useEffect(() => {
        if (!passwordLoginEnabled && otpLoginEnabled) setLoginMode("otp");
    }, [otpLoginEnabled, passwordLoginEnabled]);

    useEffect(() => {
        if (cooldown <= 0) return undefined;
        const timer = window.setInterval(
            () => setCooldown((value) => Math.max(0, value - 1)),
            1000
        );
        return () => window.clearInterval(timer);
    }, [cooldown]);

    useEffect(() => {
        if (otpRequested) otpCodeInputRef.current?.focus();
    }, [otpRequested]);

    useEffect(() => {
        if (!socialCode || socialExchangeStarted.current) return;

        socialExchangeStarted.current = true;
        setSubmitting(true);
        customerAccountService
            .exchangeSocialLogin(socialCode)
            .then((response) => {
                establishSession(response.token, response.data);
                continueAfterCustomerAuth(navigate, returnPath);
            })
            .catch((error) => {
                setErrors({
                    general:
                        error.response?.data?.errors?.code?.[0] ||
                        error.response?.data?.message ||
                        "Unable to complete social login.",
                });
            })
            .finally(() => setSubmitting(false));
    }, [establishSession, navigate, searchParams, socialCode]);

    const submit = async (event) => {
        event.preventDefault();
        if (loginMode === "otp") {
            if (otpRequested) await verifyOtp();
            else await requestOtp();
            return;
        }

        setSubmitting(true);
        setErrors({});

        try {
            const response = await customerAccountService.login({
                identifier: form.identifier,
                password: form.password,
            });
            establishSession(response.token, response.data, form.remember);
            continueAfterCustomerAuth(navigate, returnPath);
        } catch (error) {
            setErrors(
                error.response?.data?.errors || {
                    general: error.response?.data?.message || "Unable to sign in.",
                }
            );
        } finally {
            setSubmitting(false);
        }
    };

    const requestOtp = async () => {
        setSubmitting(true);
        setErrors({});
        try {
            if (!otpUsesEmail && !selectedOtpDeliveryChannel) {
                setErrors({
                    delivery_channel: ["Choose SMS or WhatsApp for the login code."],
                });
                return;
            }

            const response = await customerAccountService.requestLoginOtp(
                otpForm.identifier,
                selectedOtpDeliveryChannel
            );
            const deliveredBy =
                response.data?.delivery_channel || selectedOtpDeliveryChannel;
            setOtpRequested(true);
            setOtpDestination(response.data?.destination || otpForm.identifier);
            setCooldown(Number(response.data?.resend_after || 60));
            setOtpForm((current) => ({
                ...current,
                code: "",
                delivery_channel: deliveredBy,
            }));
        } catch (error) {
            setErrors(
                error.response?.data?.errors || {
                    general: error.response?.data?.message || "Unable to send a login code.",
                }
            );
        } finally {
            setSubmitting(false);
        }
    };

    const verifyOtp = async () => {
        if (otpForm.code.length !== otpCodeLength) {
            setErrors({ code: ["Enter the " + otpCodeLength + "-digit login code."] });
            otpCodeInputRef.current?.focus();
            return;
        }

        setSubmitting(true);
        setErrors({});
        try {
            const response = await customerAccountService.verifyLoginOtp(otpForm);
            establishSession(response.token, response.data);
            continueAfterCustomerAuth(navigate, returnPath);
        } catch (error) {
            setErrors(
                error.response?.data?.errors || {
                    general: error.response?.data?.message || "Unable to verify the login code.",
                }
            );
        } finally {
            setSubmitting(false);
        }
    };

    const passwordIdentifierLabel = identifierLabel(passwordIdentifiers);
    const otpIdentifierLabel = identifierLabel(otpChannels);
    const changeOtpIdentifier = () => {
        setOtpRequested(false);
        setOtpDestination("");
        setCooldown(0);
        setOtpForm((current) => ({
            ...current,
            code: "",
            delivery_channel: "",
        }));
        setErrors({});
    };

    return (
        <AuthShell
            eyebrow="Welcome back"
            title="Sign in to your account"
            description="Access orders, account details and secure customer services."
        >
            <form onSubmit={submit} className="space-y-5">
                {invitedEmail && returnPath?.startsWith("/account/") ? (
                    <div className="rounded-xl bg-blue-50 px-4 py-3 text-sm text-blue-800">
                        Sign in with <strong className="break-all">{invitedEmail}</strong> to see your order. No account yet?{" "}
                        <Link to={`/register?from=${encodeURIComponent(returnPath)}${inviteHash(invitedEmail)}`} className="font-bold underline">Create one with this email</Link>{" "}
                        and your order will be waiting there.
                    </div>
                ) : null}
                {passwordReset ? (
                    <div className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
                        Password reset successfully. Sign in with your new password.
                    </div>
                ) : null}
                {registrationComplete ? (
                    <div className="rounded-xl bg-blue-50 px-4 py-3 text-sm font-medium text-blue-700">
                        Account created. Use a one-time code to verify your contact and sign in.
                    </div>
                ) : null}
                {verificationSent ? (
                    <div className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
                        Account created. Check your email and verify your address before signing in.
                    </div>
                ) : null}
                {emailVerified ? (
                    <div className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
                        Email verified successfully.
                        {!approvalPending && !accountInactive ? " You can now sign in." : ""}
                    </div>
                ) : null}
                {approvalPending ? (
                    <div className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
                        Your account is waiting for administrator approval. We will allow sign in
                        after activation.
                    </div>
                ) : null}
                {accountInactive ? (
                    <div className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
                        Your account was created but is not active yet. Please contact support.
                    </div>
                ) : null}
                {socialError ? (
                    <div className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
                        Social login could not be completed. Please try again.
                    </div>
                ) : null}
                {errors.general ? (
                    <div className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
                        {errors.general}
                    </div>
                ) : null}
                {socialCode && submitting ? (
                    <div className="rounded-xl bg-blue-50 px-4 py-3 text-sm font-medium text-blue-700">
                        Completing social login...
                    </div>
                ) : null}
                {passwordLoginEnabled && otpLoginEnabled ? (
                    <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1">
                        <ModeButton
                            active={loginMode === "password"}
                            label="Password"
                            icon={LockKeyhole}
                            onClick={() => setLoginMode("password")}
                        />
                        <ModeButton
                            active={loginMode === "otp"}
                            label="One-time code"
                            icon={KeyRound}
                            onClick={() => setLoginMode("otp")}
                        />
                    </div>
                ) : null}
                {passwordLoginEnabled && loginMode === "password" ? (
                    <>
                        <FormField
                            label={passwordIdentifierLabel}
                            error={errors.identifier}
                            required
                        >
                            <IdentifierInput
                                options={passwordIdentifiers}
                                value={form.identifier}
                                onChange={(identifier) => setForm({ ...form, identifier })}
                                phoneCountry={phoneCountry}
                            />
                        </FormField>
                        <FormField label="Password" error={errors.password} required>
                            <div className="relative">
                                <LockKeyhole
                                    className="absolute left-3.5 top-3 text-slate-400"
                                    size={18}
                                />
                                <input
                                    className={`${inputClass} px-11`}
                                    type={showPassword ? "text" : "password"}
                                    autoComplete="current-password"
                                    value={form.password}
                                    placeholder="Enter your password"
                                    onChange={(event) =>
                                        setForm({ ...form, password: event.target.value })
                                    }
                                    required
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword((value) => !value)}
                                    className="absolute right-3 top-2.5 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                    title={showPassword ? "Hide password" : "Show password"}
                                >
                                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                </button>
                            </div>
                        </FormField>
                        <div className="-mt-2 flex items-center justify-between gap-3">
                            <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-600">
                                <input
                                    type="checkbox"
                                    checked={form.remember}
                                    onChange={(event) =>
                                        setForm({ ...form, remember: event.target.checked })
                                    }
                                    className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                                />
                                <span>Remember me</span>
                            </label>
                            {passwordIdentifiers.email ? (
                                <Link
                                    to="/forgot-password"
                                    className="text-sm font-semibold text-blue-600 hover:text-blue-700"
                                >
                                    Forgot password?
                                </Link>
                            ) : null}
                        </div>
                        <button
                            type="submit"
                            disabled={submitting}
                            className="h-11 w-full rounded-xl bg-blue-600 text-sm font-bold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            {submitting ? "Signing in..." : "Sign in"}
                        </button>
                    </>
                ) : null}
                {otpLoginEnabled && loginMode === "otp" ? (
                    <div className="space-y-4">
                        {!otpRequested ? (
                            <>
                                <FormField
                                    label={otpIdentifierLabel}
                                    error={errors.identifier}
                                    required
                                >
                                    <IdentifierInput
                                        options={otpChannels}
                                        value={otpForm.identifier}
                                        onChange={(identifier) =>
                                            setOtpForm({ identifier, code: "", delivery_channel: "" })
                                        }
                                        phoneCountry={phoneCountry}
                                    />
                                </FormField>
                                {!otpUsesEmail &&
                                availablePhoneOtpChannels.length > 1 ? (
                                    <FormField
                                        label="Send code via"
                                        error={errors.delivery_channel}
                                        required
                                    >
                                        <div className="grid grid-cols-2 gap-2">
                                            {availablePhoneOtpChannels.map((channel) => (
                                                <button
                                                    key={channel}
                                                    type="button"
                                                    onClick={() => {
                                                        setOtpForm((current) => ({
                                                            ...current,
                                                            delivery_channel: channel,
                                                        }));
                                                        setErrors((current) => ({
                                                            ...current,
                                                            delivery_channel: undefined,
                                                        }));
                                                    }}
                                                    className={
                                                        "h-11 rounded-xl border text-sm font-bold transition " +
                                                        (selectedOtpDeliveryChannel === channel
                                                            ? "border-blue-600 bg-blue-50 text-blue-700"
                                                            : "border-slate-200 bg-white text-slate-600 hover:border-blue-300")
                                                    }
                                                >
                                                    {channel === "sms"
                                                        ? "SMS"
                                                        : "WhatsApp"}
                                                </button>
                                            ))}
                                        </div>
                                    </FormField>
                                ) : null}
                                <button
                                    type="submit"
                                    disabled={submitting || !otpForm.identifier.trim()}
                                    className="h-11 w-full rounded-xl bg-blue-600 text-sm font-bold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                    {submitting ? "Sending code..." : "Continue"}
                                </button>
                                <p className="text-center text-xs leading-5 text-slate-500">
                                    We will send a short-lived code using your selected available
                                    method. Standard messaging rates may apply.
                                </p>
                            </>
                        ) : (
                            <div className="space-y-5 text-center">
                                <div>
                                    <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-blue-50 text-blue-600">
                                        <KeyRound size={22} />
                                    </span>
                                    <h3 className="mt-3 text-lg font-bold text-slate-950">
                                        {otpForm.delivery_channel === "whatsapp"
                                            ? "Check WhatsApp"
                                            : otpForm.identifier.includes("@")
                                              ? "Check your email"
                                              : "Check your messages"}
                                    </h3>
                                    <p className="mt-1 text-sm leading-6 text-slate-500">
                                        If an eligible account exists, a {otpCodeLength}-digit
                                        security code was sent to
                                        <span className="block font-semibold text-slate-800">
                                            {otpDestination}
                                        </span>
                                    </p>
                                    <button
                                        type="button"
                                        onClick={changeOtpIdentifier}
                                        disabled={submitting}
                                        className="mt-1 rounded-lg px-2 py-1 text-xs font-bold text-blue-600 hover:bg-blue-50 disabled:opacity-50"
                                    >
                                        Change{" "}
                                        {otpForm.identifier.includes("@") ? "email" : "phone"}
                                    </button>
                                </div>
                                <div>
                                    <OtpCodeInput
                                        inputRef={otpCodeInputRef}
                                        value={otpForm.code}
                                        length={otpCodeLength}
                                        hasError={Boolean(errors.code)}
                                        onChange={(code) => {
                                            setOtpForm({ ...otpForm, code });
                                            if (errors.code) {
                                                setErrors((current) => ({
                                                    ...current,
                                                    code: undefined,
                                                }));
                                            }
                                        }}
                                    />
                                    {errors.code ? (
                                        <p className="mt-2 text-xs font-medium text-rose-600">
                                            {Array.isArray(errors.code)
                                                ? errors.code[0]
                                                : errors.code}
                                        </p>
                                    ) : null}
                                </div>
                                <p id="otp-expiry-hint" className="-mt-2 text-xs text-slate-500">
                                    The code expires in {Number(otpLogin.expires_minutes || 5)}{" "}
                                    minutes. Never share it with anyone.
                                </p>
                                <button
                                    type="submit"
                                    disabled={submitting || otpForm.code.length !== otpCodeLength}
                                    className="h-11 w-full rounded-xl bg-blue-600 text-sm font-bold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    {submitting ? "Verifying..." : "Verify and sign in"}
                                </button>
                                <div className="flex min-h-8 items-center justify-center gap-1.5 text-sm">
                                    <span className="text-slate-500">Didn’t receive the code?</span>
                                    {cooldown > 0 ? (
                                        <span
                                            className="font-semibold text-slate-400"
                                            aria-live="polite"
                                        >
                                            Resend in {cooldown}s
                                        </span>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={requestOtp}
                                            disabled={submitting}
                                            className="font-bold text-blue-600 hover:text-blue-700 disabled:opacity-50"
                                        >
                                            Resend
                                        </button>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                ) : null}
                {!otpRequested ? (
                    <SocialLoginButtons
                        socialLogin={socialLogin}
                        showDivider={passwordLoginEnabled || otpLoginEnabled}
                    />
                ) : null}
                {registrationEnabled ? (
                    <p className="text-center text-sm text-slate-500">
                        New customer?{" "}
                        <Link
                            to={
                                (returnPath ? `/register?from=${encodeURIComponent(returnPath)}` : "/register") + inviteHash(invitedEmail)
                            }
                            className="font-bold text-blue-600 hover:text-blue-700"
                        >
                            Create an account
                        </Link>
                    </p>
                ) : null}
            </form>
        </AuthShell>
    );
}

function ModeButton({ active, label, icon: Icon, onClick }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg text-sm font-bold transition ${active ? "bg-white text-blue-700 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
        >
            <Icon size={16} /> {label}
        </button>
    );
}

function IdentifierInput({ options, value, onChange, phoneCountry }) {
    if (options.phone && !options.email) {
        return (
            <CountryPhoneInput
                value={value}
                onChange={onChange}
                countries={phoneCountry.countries || []}
                defaultCountry={phoneCountry.default_country}
                autoComplete="username"
                required
            />
        );
    }

    const IdentifierIcon = options.email && !options.phone ? Mail : UserRound;

    return (
        <div className="relative">
            <IdentifierIcon
                className="pointer-events-none absolute left-3.5 top-3 text-slate-400"
                size={18}
            />
            <input
                className={`${inputClass} pl-11`}
                type="text"
                autoComplete="username"
                value={value}
                onChange={(event) => onChange(event.target.value)}
                placeholder={identifierPlaceholder(options)}
                required
            />
        </div>
    );
}

function OtpCodeInput({ inputRef, value, length, hasError, onChange }) {
    const [focused, setFocused] = useState(false);
    const activeIndex = Math.min(value.length, length - 1);

    return (
        <div className="relative mx-auto max-w-[280px]">
            <div
                className="grid gap-1.5"
                style={{ gridTemplateColumns: `repeat(${length}, minmax(0, 1fr))` }}
                aria-hidden="true"
            >
                {Array.from({ length }, (_, index) => {
                    const active = focused && index === activeIndex && value.length < length;
                    const filled = Boolean(value[index]);

                    return (
                        <span
                            key={index}
                            className={`grid h-10 place-items-center rounded-lg border text-lg font-bold tabular-nums transition ${
                                hasError
                                    ? "border-rose-300 bg-rose-50 text-rose-700"
                                    : active
                                      ? "border-blue-500 bg-white text-slate-950 ring-4 ring-blue-500/10"
                                      : filled
                                        ? "border-blue-200 bg-blue-50 text-blue-700"
                                        : "border-slate-200 bg-white text-slate-900"
                            }`}
                        >
                            {value[index] || ""}
                        </span>
                    );
                })}
            </div>
            <input
                ref={inputRef}
                className="absolute inset-0 z-10 h-full w-full cursor-text opacity-0"
                type="text"
                value={value}
                onChange={(event) =>
                    onChange(event.target.value.replace(/\D/g, "").slice(0, length))
                }
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern={`[0-9]{${length}}`}
                maxLength={length}
                aria-label={`Enter the ${length}-digit login code`}
                aria-describedby="otp-expiry-hint"
                aria-invalid={hasError}
                required
            />
        </div>
    );
}

function identifierLabel(options) {
    if (options.email && options.phone) return "Email address or phone number";
    return options.phone ? "Phone number" : "Email address";
}

function identifierPlaceholder(options) {
    if (options.email && options.phone) return "you@example.com or +8801...";
    return options.phone ? "+8801..." : "you@example.com";
}

function SetPassword({ token }) {
    const navigate = useNavigate();
    const [form, setForm] = useState({ password: "", password_confirmation: "" });
    const [errors, setErrors] = useState({});
    const [submitting, setSubmitting] = useState(false);

    const submit = async (event) => {
        event.preventDefault();
        setSubmitting(true);
        setErrors({});
        try {
            await customerAccountService.setPassword({ token, ...form });
            navigate("/login", { replace: true });
        } catch (error) {
            setErrors(
                error.response?.data?.errors || {
                    general: "This setup link is invalid or expired.",
                }
            );
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <AuthShell
            eyebrow="Secure setup"
            title="Create your password"
            description="Choose a strong password to activate your customer account."
        >
            <form onSubmit={submit} className="space-y-5">
                {errors.general || errors.token ? (
                    <div className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
                        {errors.general || errors.token}
                    </div>
                ) : null}
                <FormField label="New password" error={errors.password} required>
                    <input
                        className={inputClass}
                        type="password"
                        autoComplete="new-password"
                        value={form.password}
                        onChange={(event) => setForm({ ...form, password: event.target.value })}
                        required
                    />
                </FormField>
                <FormField label="Confirm password" required>
                    <input
                        className={inputClass}
                        type="password"
                        autoComplete="new-password"
                        value={form.password_confirmation}
                        onChange={(event) =>
                            setForm({ ...form, password_confirmation: event.target.value })
                        }
                        required
                    />
                </FormField>
                <button
                    type="submit"
                    disabled={submitting}
                    className="h-11 w-full rounded-xl bg-blue-600 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                    {submitting ? "Saving..." : "Set password"}
                </button>
            </form>
        </AuthShell>
    );
}
