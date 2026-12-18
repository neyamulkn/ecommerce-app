import { CheckCircle2, Clock3, Mail, MapPin, UserRound } from "lucide-react";
import { useEffect, useState } from "react";

import { useOptionalFrontendSettings } from "@frontend/context/FrontendSettingsContext";
import CountryPhoneInput from "@components/input/CountryPhoneInput";

import FormField, { inputClass } from "../components/FormField";
import TimezoneSelect from "../components/TimezoneSelect";
import { useCustomerAuth } from "../context/CustomerAuthContext";
import { customerAccountService } from "../services/customerAccountService";

import SiteSelect from '@/shared/ui/SiteSelect';

export default function Profile() {
    const { customer, refreshCustomer } = useCustomerAuth();
    const frontendSettings = useOptionalFrontendSettings();
    const registration = frontendSettings?.settings?.customer_portal?.registration || {};
    const emailMode = registration.email_mode || "required";
    const phoneMode = registration.phone_mode || "optional";
    const phoneCountry = registration.phone_country || {};
    const [form, setForm] = useState({});
    const [errors, setErrors] = useState({});
    const [message, setMessage] = useState("");
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        const profile = customer?.customer || {};
        setForm({
            first_name: profile.first_name || "",
            last_name: profile.last_name || "",
            email: customer?.email || "",
            phone: customer?.phone || "",
            present_address: profile.present_address || "",
            present_city: profile.present_city || "",
            present_state: profile.present_state || "",
            present_postal_code: profile.present_postal_code || "",
            present_country: profile.present_country || "",
            timezone: customer?.timezone || profile.timezone || "",
        });
    }, [customer]);

    const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
    const submit = async (event) => {
        event.preventDefault();
        setSubmitting(true);
        setErrors({});
        setMessage("");
        try {
            const payload = { ...form };
            delete payload.email;
            delete payload.phone;
            const response = await customerAccountService.updateProfile(payload);
            await refreshCustomer();
            setMessage(response.message || "Profile updated successfully.");
        } catch (error) {
            setErrors(
                error.response?.data?.errors || {
                    general: error.response?.data?.message || "Unable to update your profile.",
                }
            );
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <form onSubmit={submit} className="space-y-6">
            <p className="text-sm text-slate-500">Keep your contact and delivery information accurate.</p>
            {message ? (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">
                    <CheckCircle2 size={18} />
                    {message}
                </div>
            ) : null}
            {errors.general ? (
                <div className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
                    {errors.general}
                </div>
            ) : null}

            <Section
                icon={UserRound}
                title="Personal information"
                description="Used for your account and order communication."
            >
                <div className="grid gap-5 sm:grid-cols-2">
                    <FormField label="First name" error={errors.first_name} required>
                        <input
                            className={inputClass}
                            value={form.first_name || ""}
                            onChange={(event) => update("first_name", event.target.value)}
                            required
                        />
                    </FormField>
                    <FormField label="Last name" error={errors.last_name}>
                        <input
                            className={inputClass}
                            value={form.last_name || ""}
                            onChange={(event) => update("last_name", event.target.value)}
                        />
                    </FormField>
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
                                    value={form.email || ""}
                                    onChange={(event) => update("email", event.target.value)}
                                    autoComplete="email"
                                    placeholder="you@example.com"
                                    required={emailMode === "required"}
                                    disabled
                                />
                            </div>
                        </FormField>
                    ) : null}
                    {phoneMode !== "disabled" ? (
                        <FormField
                            label="Phone"
                            error={errors.phone}
                            required={phoneMode === "required"}
                        >
                            <CountryPhoneInput
                                value={form.phone || ""}
                                onChange={(value) => update("phone", value)}
                                countries={phoneCountry.countries || []}
                                defaultCountry={phoneCountry.default_country}
                                required={phoneMode === "required"}
                                disabled
                            />
                        </FormField>
                    ) : null}
                </div>
                {emailMode !== "disabled" || phoneMode !== "disabled" ? (
                    <ContactChangePanel
                        emailEnabled={emailMode !== "disabled"}
                        phoneEnabled={phoneMode !== "disabled"}
                        email={customer?.email || ""}
                        phone={customer?.phone || ""}
                        emailVerified={customer?.email_verified}
                        phoneVerified={customer?.phone_verified}
                        verification={customer?.contact_change_verification || {}}
                        emailVerificationRequired={customer?.email_verification_required}
                        phoneVerificationRequired={customer?.phone_verification_required}
                        phoneCountry={phoneCountry}
                        onChanged={refreshCustomer}
                    />
                ) : null}
            </Section>

            <Section
                icon={MapPin}
                title="Primary address"
                description="Pre-filled during checkout when available."
            >
                <div className="grid gap-5 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                        <FormField label="Street address" error={errors.present_address}>
                            <textarea
                                className={`${inputClass} h-24 py-3`}
                                value={form.present_address || ""}
                                onChange={(event) => update("present_address", event.target.value)}
                            />
                        </FormField>
                    </div>
                    <FormField label="City" error={errors.present_city}>
                        <input
                            className={inputClass}
                            value={form.present_city || ""}
                            onChange={(event) => update("present_city", event.target.value)}
                        />
                    </FormField>
                    <FormField label="State / region" error={errors.present_state}>
                        <input
                            className={inputClass}
                            value={form.present_state || ""}
                            onChange={(event) => update("present_state", event.target.value)}
                        />
                    </FormField>
                    <FormField label="Postal code" error={errors.present_postal_code}>
                        <input
                            className={inputClass}
                            value={form.present_postal_code || ""}
                            onChange={(event) => update("present_postal_code", event.target.value)}
                        />
                    </FormField>
                    <FormField label="Country" error={errors.present_country}>
                        <input
                            className={inputClass}
                            value={form.present_country || ""}
                            onChange={(event) => update("present_country", event.target.value)}
                        />
                    </FormField>
                </div>
            </Section>

            <Section
                icon={Clock3}
                title="Date and time"
                description="Choose how dates and times are shown in your account."
            >
                <div className="max-w-xl">
                    <FormField label="Timezone" error={errors.timezone}>
                        <TimezoneSelect
                            value={form.timezone || ""}
                            error={Boolean(errors.timezone)}
                            onChange={(value) => update("timezone", value)}
                        />
                    </FormField>
                    <p className="mt-2 text-xs text-slate-500">
                        Leave this on device timezone to use your current browser location.
                    </p>
                </div>
            </Section>

            <div className="flex justify-end">
                <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-blue-600/20 hover:bg-blue-700 disabled:opacity-60"
                >
                    {submitting ? "Saving changes..." : "Save changes"}
                </button>
            </div>
        </form>
    );
}

function ContactChangePanel({
    emailEnabled,
    phoneEnabled,
    email,
    phone,
    emailVerified,
    phoneVerified,
    verification,
    emailVerificationRequired,
    phoneVerificationRequired,
    phoneCountry,
    onChanged,
}) {
    const initialType = emailEnabled ? "email" : "phone";
    const [type, setType] = useState(initialType);
    const [value, setValue] = useState("");
    const [code, setCode] = useState("");
    const [codeSent, setCodeSent] = useState(false);
    const [deliveryChannel, setDeliveryChannel] = useState(
        verification.phone_delivery_channels?.[0] || ""
    );
    const [feedback, setFeedback] = useState({ type: "", message: "" });
    const [submitting, setSubmitting] = useState(false);
    const [purpose, setPurpose] = useState("change");
    const deliveryChannels = verification.phone_delivery_channels || [];
    const verificationRequired = Boolean(verification[type]);
    const currentValue = type === "email" ? email : phone;
    const currentVerified = type === "email" ? emailVerified : phoneVerified;

    const currentVerificationRequired =
        type === "email" ? emailVerificationRequired : phoneVerificationRequired;

    const reset = (nextType = type) => {
        setType(nextType);
        setPurpose("change");
        setValue("");
        setCode("");
        setCodeSent(false);
        setFeedback({ type: "", message: "" });
    };

    const verifyCurrent = () => {
        if (!currentValue) return;

        setPurpose("verify");
        setValue(currentValue);
        setCode("");
        setCodeSent(false);
        setFeedback({ type: "", message: "" });
    };

    const requestChange = async () => {
        setSubmitting(true);
        setFeedback({ type: "", message: "" });
        try {
            const response = await customerAccountService.requestContactChange({
                type,
                value,
                purpose,
                delivery_channel: type === "phone" ? deliveryChannel || undefined : "email",
            });

            if (response.data?.updated === false) {
                setCodeSent(true);
                setFeedback({ type: "success", message: response.message });
            } else {
                await onChanged();
                reset(type);
                setFeedback({ type: "success", message: response.message });
            }
        } catch (error) {
            setFeedback({
                type: "error",
                message:
                    Object.values(error.response?.data?.errors || {}).flat()[0] ||
                    error.response?.data?.message ||
                    "Unable to start the contact change.",
            });
        } finally {
            setSubmitting(false);
        }
    };

    const confirmChange = async () => {
        setSubmitting(true);
        setFeedback({ type: "", message: "" });
        try {
            const response = await customerAccountService.verifyContactChange({
                type,
                value,
                code,
                purpose,
            });
            await onChanged();
            reset(type);
            setFeedback({ type: "success", message: response.message });
        } catch (error) {
            setFeedback({
                type: "error",
                message:
                    Object.values(error.response?.data?.errors || {}).flat()[0] ||
                    error.response?.data?.message ||
                    "The verification code could not be confirmed.",
            });
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="mt-6 rounded-xl border border-blue-100 bg-blue-50/50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h4 className="text-sm font-bold text-slate-900">Verify or change contact</h4>
                    <p className="mt-1 text-xs text-slate-500">
                        Verify existing contacts or securely change them using an OTP.
                    </p>
                </div>
                <div className="flex rounded-lg border border-slate-200 bg-white p-1">
                    {emailEnabled ? (
                        <button
                            type="button"
                            onClick={() => reset("email")}
                            className={type === "email" ? "rounded-md bg-blue-600 px-3 py-1.5 text-xs font-bold text-white" : "rounded-md px-3 py-1.5 text-xs font-bold text-slate-600"}
                        >
                            Email
                        </button>
                    ) : null}
                    {phoneEnabled ? (
                        <button
                            type="button"
                            onClick={() => reset("phone")}
                            className={type === "phone" ? "rounded-md bg-blue-600 px-3 py-1.5 text-xs font-bold text-white" : "rounded-md px-3 py-1.5 text-xs font-bold text-slate-600"}
                        >
                            Phone
                        </button>
                    ) : null}
                </div>
            </div>

            <div className="mt-4 grid gap-3 lg:grid-cols-2">
                <div>
                    <p className="mb-1.5 text-xs font-semibold text-slate-500">
                        Current {type}: {currentValue || "Not set"}
                    </p>
                    <div className="mb-2 flex items-center gap-2">
                        <p className={currentVerified ? "text-xs font-semibold text-emerald-600" : "text-xs font-semibold text-amber-600"}>
                            {currentVerified ? "Verified" : "Unverified"}
                        </p>
                        {!currentVerified && currentValue && purpose !== "verify" ? (
                            <button
                                type="button"
                                onClick={verifyCurrent}
                                className="text-xs font-bold text-blue-700 hover:underline"
                            >
                                Verify now
                            </button>
                        ) : null}
                        {!currentVerified && currentValue && currentVerificationRequired ? (
                            <span className="text-xs font-medium text-rose-600">
                                Required by portal settings
                            </span>
                        ) : null}
                        {purpose === "verify" ? (
                            <button
                                type="button"
                                onClick={() => reset(type)}
                                className="text-xs font-bold text-slate-600 hover:underline"
                            >
                                Change instead
                            </button>
                        ) : null}
                    </div>
                    {purpose === "verify" ? (
                        <div className="rounded-lg border border-blue-100 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700">
                            Verify {currentValue}
                        </div>
                    ) : type === "email" ? (
                        <div className="relative">
                            <Mail
                                className="pointer-events-none absolute left-3.5 top-3 text-slate-400"
                                size={18}
                            />
                            <input
                                className={inputClass + " pl-11"}
                                type="email"
                                value={value}
                                onChange={(event) => setValue(event.target.value)}
                                placeholder="New email address"
                                disabled={codeSent}
                            />
                        </div>
                    ) : (
                        <CountryPhoneInput
                            value={value}
                            onChange={setValue}
                            countries={phoneCountry.countries || []}
                            defaultCountry={phoneCountry.default_country}
                            disabled={codeSent}
                        />
                    )}
                </div>
                <div className="space-y-3">
                    {type === "phone" && deliveryChannels.length > 1 && !codeSent ? (
                        <SiteSelect
                            className={inputClass}
                            value={deliveryChannel}
                            onChange={(event) => setDeliveryChannel(event.target.value)}
                        >
                            {deliveryChannels.map((channel) => (
                                <option key={channel} value={channel}>
                                    Send OTP by {channel === "sms" ? "SMS" : "WhatsApp"}
                                </option>
                            ))}
                        </SiteSelect>
                    ) : null}
                    {codeSent ? (
                        <input
                            className={inputClass}
                            value={code}
                            onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            placeholder="Enter verification code"
                        />
                    ) : (
                        <p className="rounded-lg bg-white px-3 py-2.5 text-xs text-slate-600">
                            {purpose === "verify"
                                ? `An OTP will be sent to your current ${type}.`
                                : verificationRequired
                                ? "The new contact is saved only after OTP verification."
                                : "Verification is disabled in portal settings; this change is immediate."}
                        </p>
                    )}
                    {feedback.message ? (
                        <p
                            className={
                                feedback.type === "error"
                                    ? "text-xs font-medium text-rose-600"
                                    : "text-xs font-medium text-emerald-700"
                            }
                        >
                            {feedback.message}
                        </p>
                    ) : null}
                    <button
                        type="button"
                        onClick={codeSent ? confirmChange : requestChange}
                        disabled={submitting || !value || (codeSent && !code)}
                        className="rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-60"
                    >
                        {submitting
                            ? "Please wait..."
                            : codeSent
                              ? purpose === "verify"
                                  ? "Verify OTP"
                                  : "Verify OTP and change"
                              : purpose === "verify"
                                ? "Send verification OTP"
                              : verificationRequired
                                ? "Send verification OTP"
                                : "Change contact"}
                    </button>
                </div>
            </div>
        </div>
    );
}

function Section({ icon: Icon, title, description, children }) {
    return (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-6 flex items-start gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-blue-700">
                    <Icon size={19} />
                </span>
                <div>
                    <h3 className="text-lg font-bold text-slate-900">{title}</h3>
                    <p className="mt-0.5 text-sm text-slate-500">{description}</p>
                </div>
            </div>
            {children}
        </section>
    );
}
