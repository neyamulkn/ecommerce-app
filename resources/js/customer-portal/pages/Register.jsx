import { CheckCircle2, Circle, Mail, XCircle } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";

import { useOptionalFrontendSettings } from "@frontend/context/FrontendSettingsContext";

import CountryPhoneInput from "@components/input/CountryPhoneInput";

import AuthShell from "../components/AuthShell";
import FormField, { inputClass } from "../components/FormField";
import SocialLoginButtons, { hasConfiguredSocialProviders } from "../components/SocialLoginButtons";
import { useCustomerAuth } from "../context/CustomerAuthContext";
import { keepAuthModal } from "../lib/authModal";
import { inviteEmail, inviteHash, rememberReturnPath } from "../lib/accountInvite";
import { continueAfterCustomerAuth } from "../lib/customerRedirect";
import { customerAccountService } from "../services/customerAccountService";

const MINIMUM_PASSWORD_LENGTH = 6;
const DEFAULT_PASSWORD_LENGTH = 8;

export default function Register() {
    const navigate = useNavigate();
    const location = useLocation();
    // From an email link: sign up with the address the order was placed with.
    const invitedEmail = inviteEmail(location.hash);
    const [searchParams] = useSearchParams();
    const { establishSession } = useCustomerAuth();
    const frontendSettings = useOptionalFrontendSettings();
    const customerPortal = frontendSettings?.settings?.customer_portal || {};
    const registrationEnabled = customerPortal.registration?.enabled !== false;
    const passwordLoginEnabled = customerPortal.authentication?.password_login_enabled !== false;
    const otpLogin = customerPortal.authentication?.otp_login || {};
    const otpLoginEnabled = Boolean(otpLogin.enabled);
    const otpChannels = otpLogin.channels || { email: true, phone: false };
    const phoneOtpDeliveryChannels = otpLogin.phone_delivery_channels || {
        sms: true,
        whatsapp: false,
    };
    const availablePhoneOtpChannels = ["sms", "whatsapp"].filter(
        (channel) => phoneOtpDeliveryChannels[channel]
    );
    const socialLogin = customerPortal.authentication?.social_login || {};
    const socialRegistrationEnabled = hasConfiguredSocialProviders(socialLogin);
    const emailMode = customerPortal.registration?.email_mode || "required";
    const phoneMode = customerPortal.registration?.phone_mode || "optional";
    const phoneCountry = customerPortal.registration?.phone_country || {};
    const directRegistrationEnabled = passwordLoginEnabled || otpLoginEnabled;
    const passwordRules = {
        min_length: Math.max(
            MINIMUM_PASSWORD_LENGTH,
            Number(
                customerPortal.authentication?.password_rules?.min_length || DEFAULT_PASSWORD_LENGTH
            )
        ),
        require_uppercase: Boolean(
            customerPortal.authentication?.password_rules?.require_uppercase
        ),
        require_lowercase:
            customerPortal.authentication?.password_rules?.require_lowercase !== false,
        require_number: customerPortal.authentication?.password_rules?.require_number !== false,
        require_symbol: Boolean(customerPortal.authentication?.password_rules?.require_symbol),
    };
    const [form, setForm] = useState({
        first_name: "",
        last_name: "",
        email: invitedEmail,
        phone: "",
        password: "",
        password_confirmation: "",
        terms: false,
    });
    const [errors, setErrors] = useState({});
    const [submitting, setSubmitting] = useState(false);
    const [passwordFocused, setPasswordFocused] = useState(false);
    const [confirmationFocused, setConfirmationFocused] = useState(false);
    const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
    const {
        min_length: minimumPasswordLength,
        require_uppercase: requiresUppercase,
        require_lowercase: requiresLowercase,
        require_number: requiresNumber,
        require_symbol: requiresSymbol,
    } = passwordRules;
    const passwordRequirements = useMemo(
        () =>
            buildPasswordRequirements(form.password, {
                min_length: minimumPasswordLength,
                require_uppercase: requiresUppercase,
                require_lowercase: requiresLowercase,
                require_number: requiresNumber,
                require_symbol: requiresSymbol,
            }),
        [
            form.password,
            minimumPasswordLength,
            requiresLowercase,
            requiresNumber,
            requiresSymbol,
            requiresUppercase,
        ]
    );
    const passwordRulesMet = passwordRequirements.every((requirement) => requirement.met);
    const passwordsMatch =
        form.password_confirmation !== "" && form.password === form.password_confirmation;
    const passwordReady = passwordRulesMet && passwordsMatch;
    const passwordChecklistExpanded =
        passwordFocused ||
        confirmationFocused ||
        Boolean(errors.password) ||
        (form.password.length > 0 && !passwordRulesMet) ||
        (form.password_confirmation.length > 0 && !passwordsMatch);

    const submit = async (event) => {
        event.preventDefault();
        const firstName = form.first_name.trim();
        const lastName = form.last_name.trim();

        if (!firstName) {
            setErrors({ first_name: ["Enter your first name."] });
            return;
        }

        setSubmitting(true);
        setErrors({});
        try {
            const response = await customerAccountService.register({
                ...form,
                first_name: firstName,
                last_name: lastName,
            });
            if (
                response.activation_required ||
                response.email_verification_required ||
                response.otp_login_required
            ) {
                const canStartOtpVerification =
                    response.otp_login_required &&
                    !response.activation_required &&
                    !response.email_verification_required;
                const otpIdentifier =
                    otpChannels.email && form.email.trim()
                        ? form.email.trim()
                        : otpChannels.phone && form.phone.trim()
                          ? form.phone.trim()
                          : "";

                if (canStartOtpVerification && otpIdentifier) {
                    const usesPhoneOtp = !otpIdentifier.includes("@");
                    const automaticDeliveryChannel = usesPhoneOtp
                        ? availablePhoneOtpChannels.length === 1
                            ? availablePhoneOtpChannels[0]
                            : ""
                        : "email";
                    let registrationOtp = {
                        identifier: otpIdentifier,
                        destination: "",
                        resendAfter: 0,
                        sent: false,
                        error: "",
                        deliveryChannel: automaticDeliveryChannel,
                    };

                    if (automaticDeliveryChannel) {
                        try {
                            const otpResponse =
                                await customerAccountService.requestLoginOtp(
                                    otpIdentifier,
                                    automaticDeliveryChannel
                                );
                            registrationOtp = {
                                ...registrationOtp,
                                destination:
                                    otpResponse.data?.destination || otpIdentifier,
                                resendAfter: Number(
                                    otpResponse.data?.resend_after || 60
                                ),
                                sent: true,
                                deliveryChannel:
                                    otpResponse.data?.delivery_channel ||
                                    automaticDeliveryChannel,
                            };
                        } catch (otpError) {
                            registrationOtp.error =
                                firstApiError(otpError) ||
                                "Your account was created, but the login code could not be sent. Please try again.";
                        }
                    }

                    navigate("/login?registration_complete=1", {
                        replace: true,
                        state: keepAuthModal(location, { registrationOtp }),
                    });
                    return;
                }

                const params = new URLSearchParams();
                if (response.admin_approval_required) params.set("approval_pending", "1");
                if (response.activation_required && !response.admin_approval_required) {
                    params.set("account_inactive", "1");
                }
                if (response.email_verification_required) params.set("verification_sent", "1");
                if (response.otp_login_required && !response.email_verification_required) {
                    params.set("registration_complete", "1");
                }
                // After confirming the email (often in another tab) they come back to the order they came for.
                rememberReturnPath(searchParams.get("from"));
                if (searchParams.get("from")) params.set("from", searchParams.get("from"));
                navigate(`/login?${params.toString()}`, { replace: true, state: keepAuthModal(location) });
            } else {
                establishSession(response.token, response.data);
                continueAfterCustomerAuth(navigate, searchParams.get("from"));
            }
        } catch (error) {
            setErrors(
                error.response?.data?.errors || {
                    general: error.response?.data?.message || "Unable to create your account.",
                }
            );
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <AuthShell
            eyebrow="New customer"
            title="Create your account"
            description="Register once to manage purchases and account details from any device."
        >
            {!registrationEnabled ? (
                <div className="space-y-5">
                    <div className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
                        New customer registration is currently unavailable.
                    </div>
                    <Link to="/login" className="block text-center font-bold text-blue-600">
                        Return to sign in
                    </Link>
                </div>
            ) : !directRegistrationEnabled ? (
                <div className="space-y-5">
                    <div className="rounded-xl bg-blue-50 px-4 py-3 text-sm font-medium text-blue-700">
                        Direct registration is disabled. Continue with an available social login
                        provider to create your account.
                    </div>
                    {socialRegistrationEnabled ? (
                        <SocialLoginButtons socialLogin={socialLogin} showDivider={false} />
                    ) : null}
                    <Link to="/login" className="block text-center font-bold text-blue-600">
                        Continue to sign in
                    </Link>
                </div>
            ) : (
                <form onSubmit={submit} className="space-y-5">
                    {errors.general ? (
                        <div className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
                            {errors.general}
                        </div>
                    ) : null}
                    <div className="grid gap-4 sm:grid-cols-2">
                        <FormField label="First name" error={errors.first_name} required>
                            <input
                                className={inputClass}
                                value={form.first_name}
                                onChange={(event) =>
                                    update("first_name", removeLeadingWhitespace(event.target.value))
                                }
                                onBlur={(event) => update("first_name", event.target.value.trim())}
                                autoComplete="given-name"
                                maxLength={100}
                                placeholder="Enter First Name"
                                required
                            />
                        </FormField>
                        <FormField label="Last name" error={errors.last_name}>
                            <input
                                className={inputClass}
                                value={form.last_name}
                                onChange={(event) =>
                                    update("last_name", removeLeadingWhitespace(event.target.value))
                                }
                                onBlur={(event) => update("last_name", event.target.value.trim())}
                                autoComplete="family-name"
                                maxLength={100}
                                placeholder="Enter Last Name"
                            />
                        </FormField>
                    </div>
                    {emailMode !== "disabled" ? (
                        <FormField
                            label="Email address"
                            error={errors.email}
                            required={emailMode === "required"}
                        >
                            <div className="relative">
                                <Mail
                                    className="pointer-events-none absolute left-3.5 top-3 text-slate-400"
                                    size={18}
                                />
                                <input
                                    className={`${inputClass} pl-11`}
                                    type="email"
                                    value={form.email}
                                    onChange={(event) => update("email", event.target.value)}
                                    autoComplete="email"
                                    placeholder="you@example.com"
                                    required={emailMode === "required"}
                                />
                            </div>
                        </FormField>
                    ) : null}
                    {phoneMode !== "disabled" ? (
                        <FormField
                            label="Phone number"
                            error={errors.phone}
                            required={phoneMode === "required"}
                        >
                            <CountryPhoneInput
                                value={form.phone}
                                onChange={(value) => update("phone", value)}
                                countries={phoneCountry.countries || []}
                                defaultCountry={phoneCountry.default_country}
                                autoComplete="tel"
                                required={phoneMode === "required"}
                            />
                        </FormField>
                    ) : null}
                    {passwordLoginEnabled ? (
                        <div className="grid gap-4 sm:grid-cols-2">
                            <FormField label="Password" error={errors.password} required>
                                <input
                                    className={inputClass}
                                    type="password"
                                    value={form.password}
                                    onChange={(event) => update("password", event.target.value)}
                                    onFocus={() => setPasswordFocused(true)}
                                    onBlur={() => setPasswordFocused(false)}
                                    autoComplete="new-password"
                                    minLength={passwordRules.min_length}
                                    placeholder="Enter your password"
                                    required
                                />
                            </FormField>
                            <FormField label="Confirm" required>
                                <input
                                    className={inputClass}
                                    type="password"
                                    value={form.password_confirmation}
                                    onChange={(event) =>
                                        update("password_confirmation", event.target.value)
                                    }
                                    onFocus={() => setConfirmationFocused(true)}
                                    onBlur={() => setConfirmationFocused(false)}
                                    autoComplete="new-password"
                                    minLength={passwordRules.min_length}
                                    placeholder="Re-enter your password"
                                    required
                                />
                            </FormField>
                            <div className="sm:col-span-2">
                                <PasswordGuidance
                                    requirements={passwordRequirements}
                                    passwordStarted={form.password.length > 0}
                                    confirmationStarted={form.password_confirmation.length > 0}
                                    confirmationFocused={confirmationFocused}
                                    passwordsMatch={passwordsMatch}
                                    passwordRulesMet={passwordRulesMet}
                                    expanded={passwordChecklistExpanded}
                                    minimumLength={passwordRules.min_length}
                                />
                            </div>
                        </div>
                    ) : null}
                    <label className="flex items-start gap-3 text-sm leading-5 text-slate-600">
                        <input
                            type="checkbox"
                            checked={form.terms}
                            onChange={(event) => update("terms", event.target.checked)}
                            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600"
                        />
                        <span>I agree to the account terms and privacy policy.</span>
                    </label>
                    {errors.terms ? (
                        <p className="text-xs font-medium text-rose-600">{errors.terms[0]}</p>
                    ) : null}
                    <button
                        type="submit"
                        disabled={submitting || (passwordLoginEnabled && !passwordReady)}
                        className="h-11 w-full rounded-xl bg-blue-600 text-sm font-bold text-white shadow-lg shadow-blue-600/20 hover:bg-blue-700 disabled:opacity-60"
                    >
                        {submitting ? "Creating account..." : "Create account"}
                    </button>
                    <SocialLoginButtons socialLogin={socialLogin} />
                    <p className="text-center text-sm text-slate-500">
                        Already registered?{" "}
                        <Link
                            to={
                                (searchParams.get("from") ? `/login?from=${encodeURIComponent(searchParams.get("from"))}` : "/login") + inviteHash(invitedEmail)
                            }
                            className="font-bold text-blue-600"
                        >
                            Sign in
                        </Link>
                    </p>
                </form>
            )}
        </AuthShell>
    );
}

function firstApiError(error) {
    const errors = error.response?.data?.errors;
    const first = errors ? Object.values(errors).flat()[0] : null;

    return first || error.response?.data?.message || "";
}

function removeLeadingWhitespace(value) {
    return value.replace(/^\s+/u, "");
}

function buildPasswordRequirements(password, rules) {
    return [
        {
            key: "length",
            label: `At least ${rules.min_length} characters`,
            met: password.length >= rules.min_length,
            enabled: true,
        },
        {
            key: "uppercase",
            label: "One uppercase letter (A–Z)",
            met: /[A-Z]/.test(password),
            enabled: rules.require_uppercase,
        },
        {
            key: "lowercase",
            label: "One lowercase letter (a–z)",
            met: /[a-z]/.test(password),
            enabled: rules.require_lowercase,
        },
        {
            key: "number",
            label: "One number (0–9)",
            met: /[0-9]/.test(password),
            enabled: rules.require_number,
        },
        {
            key: "edge-space",
            label: "No spaces at the beginning or end",
            met: password.length > 0 && password === password.trim(),
            enabled: true,
        },
        {
            key: "symbol",
            label: "One symbol (!@#$…)",
            met: /[^A-Za-z0-9\s]/.test(password),
            enabled: rules.require_symbol,
        },
    ].filter((requirement) => requirement.enabled);
}

function PasswordGuidance({
    requirements,
    passwordStarted,
    confirmationStarted,
    confirmationFocused,
    passwordsMatch,
    passwordRulesMet,
    expanded,
    minimumLength,
}) {
    if (!expanded && !passwordStarted) {
        return <p className="text-xs text-slate-500">Use at least {minimumLength} characters.</p>;
    }

    if (!expanded && passwordRulesMet) {
        return (
            <p className="flex items-center gap-2 text-xs font-semibold text-emerald-600">
                <CheckCircle2 className="size-4" />
                Password meets all enabled requirements.
            </p>
        );
    }

    return (
        <div
            className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3"
            aria-live="polite"
        >
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Your password needs
            </p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {requirements.map((requirement) => (
                    <Requirement
                        key={requirement.key}
                        label={requirement.label}
                        met={requirement.met}
                        started={passwordStarted}
                    />
                ))}
                {confirmationStarted || confirmationFocused ? (
                    <Requirement
                        label="Both passwords match"
                        met={passwordsMatch}
                        started={confirmationStarted}
                    />
                ) : null}
            </div>
        </div>
    );
}

function Requirement({ label, met, started }) {
    const Icon = met ? CheckCircle2 : started ? XCircle : Circle;
    const color = met ? "text-emerald-600" : started ? "text-rose-500" : "text-slate-400";

    return (
        <span className={`flex items-center gap-2 text-xs font-medium ${color}`}>
            <Icon className="size-4 shrink-0" />
            {label}
        </span>
    );
}
