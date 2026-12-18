import { ExternalLink, KeyRound, MessageCircle, RefreshCcw, Share2, ShieldCheck, UserPlus } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import InfoAlert from "@/backend/components/alert/InfoAlert";
import CommonButton from "@/backend/components/button/Button";
import SecondaryButton from "@/backend/components/button/SecondaryButton";
import CommonInput from "@/backend/components/input/CommonInput";
import InputSelect from "@/backend/components/input/InputSelect";
import MultiSelectDropdown from "@/backend/components/input/MultiSelectDropdown";
import SearchableSelect from "@/backend/components/input/SearchableSelect";
import { ToggleButton } from "@/backend/components/input/toggle";
import ClipboardCopyButton from "@/backend/components/ui/clipboard-copy-button";

import api from "@backend/api/axios";
import { toastNotify } from "@backend/utils/toast";

import { SettingsCard, SettingsTabs, SettingsTabsContent } from "../components";

const DEFAULT_SETTINGS = {
    booking_contact: {
        whatsapp_enabled: true,
        whatsapp_number: "",
        call_enabled: true,
        phone: "",
        whatsapp_message: "Hello, I need help with my order {order_number}.",
    },
    profile: {
        require_email_change_verification: true,
        require_phone_change_verification: true,
    },
    registration: {
        enabled: true,
        require_email_verification: true,
        require_phone_verification: false,
        allow_guest_checkout: true,
        require_admin_approval: false,
        default_customer_status: "active",
        email_mode: "required",
        phone_mode: "optional",
        phone_country: {
            allowed_mode: "all",
            default_country: null,
            allowed_countries: [],
        },
    },
    authentication: {
        password_login_enabled: true,
        password_identifiers: { email: true, phone: false },
        otp_login: {
            enabled: false,
            channels: { email: true, phone: false },
            phone_delivery_channels: { sms: true, whatsapp: false },
            whatsapp_template_id: null,
            code_length: 6,
            expires_minutes: 5,
            resend_seconds: 60,
            max_attempts: 5,
        },
        social_login: {
            enabled: false,
            providers: { google: false, facebook: false },
            credentials: {
                google: { client_id: "", client_secret: "" },
                facebook: { client_id: "", client_secret: "" },
            },
        },
        password_rules: {
            min_length: 8,
            require_uppercase: false,
            require_lowercase: true,
            require_number: true,
            require_symbol: false,
        },
        login_limit: { max_attempts: 5, decay_minutes: 1 },
    },
};

const MINIMUM_PASSWORD_LENGTH = 6;
const MAXIMUM_CONFIGURABLE_MINIMUM = 24;
const MINIMUM_LOGIN_ATTEMPTS = 1;
const MAXIMUM_LOGIN_ATTEMPTS = 20;
const MINIMUM_LOCKOUT_MINUTES = 1;
const MAXIMUM_LOCKOUT_MINUTES = 60;
const OTP_CODE_LENGTH_OPTIONS = [
    { value: 4, label: "4 digits", description: "Faster to enter" },
    { value: 6, label: "6 digits", description: "Recommended" },
    { value: 8, label: "8 digits", description: "Higher security" },
];
const OTP_EXPIRY_OPTIONS = [
    { value: 2, label: "2 minutes" },
    { value: 5, label: "5 minutes", description: "Recommended" },
    { value: 10, label: "10 minutes" },
    { value: 15, label: "15 minutes" },
];
const OTP_RESEND_OPTIONS = [
    { value: 30, label: "30 seconds" },
    { value: 60, label: "60 seconds", description: "Recommended" },
    { value: 90, label: "90 seconds" },
    { value: 120, label: "2 minutes" },
    { value: 300, label: "5 minutes" },
];
const OTP_ATTEMPT_OPTIONS = [
    { value: 3, label: "3 attempts" },
    { value: 5, label: "5 attempts", description: "Recommended" },
    { value: 7, label: "7 attempts" },
    { value: 10, label: "10 attempts" },
];

const portalCategoryTabs = [
    {
        value: "signup-login",
        label: "Customer Signup & Login",
        icon: UserPlus,
        description: "",
    },
    {
        value: "order-support",
        label: "Order Support",
        icon: MessageCircle,
        description: "",
    },
];

const signupLoginTabs = [
    { value: "account", label: "Registration Setup", icon: UserPlus, description: "" },
    { value: "contact", label: "Login Methods", icon: KeyRound, description: "" },
    { value: "social", label: "Social Login", icon: Share2, description: "" },
    {
        value: "password",
        label: "Password & Security",
        icon: ShieldCheck,
        description: "",
    },
];

const normalizeSettings = (settings = {}, providerConfiguration = {}) => ({
    booking_contact: {
        ...DEFAULT_SETTINGS.booking_contact,
        ...(settings.booking_contact || {}),
    },
    profile: {
        ...DEFAULT_SETTINGS.profile,
        ...(settings.profile || {}),
    },
    registration: {
        ...DEFAULT_SETTINGS.registration,
        ...(settings.registration || {}),
        phone_country: {
            ...DEFAULT_SETTINGS.registration.phone_country,
            ...(settings.registration?.phone_country || {}),
        },
    },
    authentication: {
        ...DEFAULT_SETTINGS.authentication,
        ...(settings.authentication || {}),
        password_identifiers: {
            ...DEFAULT_SETTINGS.authentication.password_identifiers,
            ...(settings.authentication?.password_identifiers || {}),
        },
        otp_login: {
            ...DEFAULT_SETTINGS.authentication.otp_login,
            ...(settings.authentication?.otp_login || {}),
            channels: {
                ...DEFAULT_SETTINGS.authentication.otp_login.channels,
                ...(settings.authentication?.otp_login?.channels || {}),
            },
            phone_delivery_channels: {
                ...DEFAULT_SETTINGS.authentication.otp_login.phone_delivery_channels,
                ...(settings.authentication?.otp_login?.phone_delivery_channels || {}),
            },
        },
        social_login: {
            ...DEFAULT_SETTINGS.authentication.social_login,
            ...(settings.authentication?.social_login || {}),
            enabled: Object.values({
                ...DEFAULT_SETTINGS.authentication.social_login.providers,
                ...(settings.authentication?.social_login?.providers || {}),
            }).some(Boolean),
            providers: {
                ...DEFAULT_SETTINGS.authentication.social_login.providers,
                ...(settings.authentication?.social_login?.providers || {}),
            },
            credentials: {
                google: {
                    client_id: providerConfiguration.google?.client_id || "",
                    client_secret: "",
                },
                facebook: {
                    client_id: providerConfiguration.facebook?.client_id || "",
                    client_secret: "",
                },
            },
        },
        password_rules: {
            ...DEFAULT_SETTINGS.authentication.password_rules,
            ...(settings.authentication?.password_rules || {}),
        },
        login_limit: {
            ...DEFAULT_SETTINGS.authentication.login_limit,
            ...(settings.authentication?.login_limit || {}),
        },
    },
});

export default function CustomerPortalSettings() {
    const [settings, setSettings] = useState(DEFAULT_SETTINGS);
    const [originalSettings, setOriginalSettings] = useState(DEFAULT_SETTINGS);
    const [activePortalCategory, setActivePortalCategory] = useState("signup-login");
    const [activeTab, setActiveTab] = useState("account");
    const [socialProviderTab, setSocialProviderTab] = useState("google");
    const [providerConfiguration, setProviderConfiguration] = useState({});
    const [communicationChannels, setCommunicationChannels] = useState({});
    const [whatsAppAuthenticationTemplates, setWhatsAppAuthenticationTemplates] = useState([]);
    const [phoneCountries, setPhoneCountries] = useState([]);
    const [siteDefaultCountry, setSiteDefaultCountry] = useState("BD");
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    const isDirty = useMemo(
        () => JSON.stringify(settings) !== JSON.stringify(originalSettings),
        [originalSettings, settings]
    );
    const formValidation = useMemo(() => settingsFormValidation(settings), [settings]);

    const update = useCallback((path, value) => {
        setSettings((current) => setAtPath(current, path, value));
    }, []);

    const updateEmailVerificationRequirement = useCallback((value) => {
        setSettings((current) => {
            const next = structuredClone(current);
            next.registration.require_email_verification = value;
            if (value) {
                next.profile.require_email_change_verification = true;
            }

            return next;
        });
    }, []);

    const updatePhoneVerificationRequirement = useCallback(
        (value) => {
            const whatsAppReady =
                Boolean(communicationChannels.whatsapp) &&
                whatsAppAuthenticationTemplates.length > 0;

            if (value && !communicationChannels.sms && !whatsAppReady) {
                toastNotify.info(
                    "Configure SMS or WhatsApp with an approved Authentication template first."
                );
                return;
            }

            setSettings((current) => {
                const next = structuredClone(current);
                const delivery = next.authentication.otp_login.phone_delivery_channels;
                next.registration.require_phone_verification = value;

                if (value) {
                    next.profile.require_phone_change_verification = true;
                    delivery.sms = Boolean(delivery.sms && communicationChannels.sms);
                    delivery.whatsapp = Boolean(delivery.whatsapp && whatsAppReady);

                    if (!delivery.sms && !delivery.whatsapp) {
                        if (communicationChannels.sms) delivery.sms = true;
                        else delivery.whatsapp = true;
                    }

                    if (delivery.whatsapp && !next.authentication.otp_login.whatsapp_template_id) {
                        next.authentication.otp_login.whatsapp_template_id =
                            whatsAppAuthenticationTemplates[0]?.id || null;
                    }
                }

                return next;
            });
        },
        [communicationChannels, whatsAppAuthenticationTemplates]
    );

    const updateContactMode = useCallback((contact, mode) => {
        setSettings((current) => {
            const next = setAtPath(current, `registration.${contact}_mode`, mode);
            const otherContact = contact === "email" ? "phone" : "email";

            if (mode === "disabled") {
                next.authentication.password_identifiers[contact] = false;
                next.authentication.otp_login.channels[contact] = false;

                if (!Object.values(next.authentication.password_identifiers).some(Boolean)) {
                    next.authentication.password_login_enabled = false;
                }

                if (!Object.values(next.authentication.otp_login.channels).some(Boolean)) {
                    next.authentication.otp_login.enabled = false;
                }

                next.registration[`require_${contact}_verification`] = false;

                const socialOnlyAvailable =
                    next.authentication.social_login.enabled &&
                    Object.values(next.authentication.social_login.providers).some(Boolean);

                if (
                    next.registration[`${otherContact}_mode`] === "disabled" &&
                    !socialOnlyAvailable
                ) {
                    next.registration[`${otherContact}_mode`] = "optional";
                }
            } else if (contact === "email" && mode !== "required") {
                next.registration.require_email_verification = false;
            }

            return ensureRegistrationLoginCoverage(next, contact);
        });
    }, []);

    const updateContactLoginMethod = useCallback((contact, method, enabled) => {
        setSettings((current) => {
            const next = structuredClone(current);
            const isPassword = method === "password";
            const methodSettings = isPassword
                ? next.authentication.password_identifiers
                : next.authentication.otp_login.channels;
            const otpWasEnabled = next.authentication.otp_login.enabled;

            if (!isPassword && enabled && !otpWasEnabled) {
                Object.keys(methodSettings).forEach((identifier) => {
                    methodSettings[identifier] = false;
                });
            }

            methodSettings[contact] = enabled;
            if (enabled) {
                if (isPassword) {
                    next.authentication.password_login_enabled = true;
                } else {
                    next.authentication.otp_login.enabled = true;

                    if (contact === "phone") {
                        const delivery =
                            next.authentication.otp_login.phone_delivery_channels;
                        const whatsAppReady =
                            Boolean(communicationChannels.whatsapp) &&
                            whatsAppAuthenticationTemplates.length > 0;

                        delivery.sms = Boolean(delivery.sms && communicationChannels.sms);
                        delivery.whatsapp = Boolean(delivery.whatsapp && whatsAppReady);

                        if (!delivery.sms && !delivery.whatsapp) {
                            if (communicationChannels.sms) delivery.sms = true;
                            else if (whatsAppReady) delivery.whatsapp = true;
                        }
                    }
                }
            } else if (!Object.values(methodSettings).some(Boolean)) {
                if (isPassword) next.authentication.password_login_enabled = false;
                else next.authentication.otp_login.enabled = false;
            }

            const coverage = registrationLoginCoverage(next);
            if (!coverage.valid && next.registration.enabled) {
                toastNotify.info(
                    `Enable another ${contact} login method before turning this one off.`
                );
                return current;
            }

            return next;
        });
    }, [communicationChannels, whatsAppAuthenticationTemplates]);

    const updatePhoneOtpDelivery = useCallback(
        (channel, enabled) => {
            setSettings((current) => {
                const next = structuredClone(current);
                const delivery =
                    next.authentication.otp_login.phone_delivery_channels;
                delivery[channel] = enabled;

                if (
                    (next.authentication.otp_login.channels.phone ||
                        next.registration.require_phone_verification ||
                        next.profile.require_phone_change_verification) &&
                    !Object.values(delivery).some(Boolean)
                ) {
                    toastNotify.info(
                        "Keep SMS or WhatsApp enabled for Phone OTP delivery."
                    );
                    return current;
                }

                if (
                    channel === "whatsapp" &&
                    enabled &&
                    !next.authentication.otp_login.whatsapp_template_id
                ) {
                    next.authentication.otp_login.whatsapp_template_id =
                        whatsAppAuthenticationTemplates[0]?.id || null;
                }

                return next;
            });
        },
        [whatsAppAuthenticationTemplates]
    );

    const updateSocialProvider = useCallback((provider, enabled) => {
        setSettings((current) => {
            const next = structuredClone(current);
            next.authentication.social_login.providers[provider] = enabled;

            if (enabled) {
                next.authentication.social_login.enabled = true;
                return next;
            }

            const hasProvider = Object.values(next.authentication.social_login.providers).some(
                Boolean
            );
            if (!hasProvider) {
                next.authentication.social_login.enabled = false;
            }

            if (authenticationMethodCount(next) === 0) {
                toastNotify.info(
                    "Enable Password or One-time Code login before removing the last social provider."
                );
                return current;
            }

            return next;
        });
    }, []);

    const loadSettings = useCallback(async () => {
        setLoading(true);
        try {
            const response = await api.get("/settings/customer-portal");
            const providers = response.data?.meta?.social_providers || {};
            const next = normalizeSettings(response.data?.data, providers);
            setSettings(next);
            setOriginalSettings(next);
            setProviderConfiguration(providers);
            setCommunicationChannels(response.data?.meta?.communication_channels || {});
            setWhatsAppAuthenticationTemplates(
                response.data?.meta?.whatsapp_authentication_templates || []
            );
            setPhoneCountries(response.data?.meta?.phone_countries || []);
            setSiteDefaultCountry(response.data?.meta?.site_default_country || "BD");
        } catch (error) {
            toastNotify.error(
                error.response?.data?.message || "Failed to load customer portal settings."
            );
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadSettings();
    }, [loadSettings]);

    const saveSettings = async () => {
        if (!isDirty) {
            toastNotify.info("No customer portal setting changes to save.");
            return;
        }

        setSaving(true);
        try {
            const response = await api.put("/settings/customer-portal", settings);
            const providers = response.data?.meta?.social_providers || {};
            const saved = normalizeSettings(response.data?.data || settings, providers);
            setSettings(saved);
            setOriginalSettings(saved);
            setProviderConfiguration(providers);
            setCommunicationChannels(response.data?.meta?.communication_channels || {});
            setWhatsAppAuthenticationTemplates(
                response.data?.meta?.whatsapp_authentication_templates || []
            );
            setPhoneCountries(response.data?.meta?.phone_countries || phoneCountries);
            setSiteDefaultCountry(response.data?.meta?.site_default_country || siteDefaultCountry);
            toastNotify.success(
                response.data?.message || "Customer portal settings saved successfully."
            );
        } catch (error) {
            const validationMessage = Object.values(error.response?.data?.errors || {})
                .flat()
                .find(Boolean);
            toastNotify.error(
                validationMessage ||
                    error.response?.data?.message ||
                    "Failed to save customer portal settings."
            );
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="rounded-lg border border-cGray200 bg-white p-6 text-sm text-body">
                Loading customer portal settings...
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <SettingsTabs
                items={portalCategoryTabs}
                value={activePortalCategory}
                onValueChange={setActivePortalCategory}
            >
                <SettingsTabsContent value="signup-login">
                    <SettingsTabs
                        items={signupLoginTabs}
                        value={activeTab}
                        onValueChange={setActiveTab}
                        orientation="vertical"
                    >
                        <SettingsTabsContent value="account">
                            <div className="space-y-5">
                                <SettingsCard title="Registration & Account Activation">
                                    <div className="grid gap-4">
                                        <ToggleField
                                            label="Allow customer registration"
                                            hint="Customers can create their own portal account."
                                            value={settings.registration.enabled}
                                            onChange={(value) =>
                                                update("registration.enabled", value)
                                            }
                                        />
                                        <ToggleField
                                            label="Require email verification"
                                            hint="New customers must verify their email before signing in."
                                            value={settings.registration.require_email_verification}
                                            onChange={updateEmailVerificationRequirement}
                                        />
                                        <ToggleField
                                            label="Require phone verification"
                                            hint="Phone is saved as unverified; customers verify it later by OTP from their profile."
                                            value={settings.registration.require_phone_verification}
                                            onChange={updatePhoneVerificationRequirement}
                                        />
                                        <ToggleField
                                            label="Require administrator approval"
                                            hint="New accounts stay pending until an administrator activates them."
                                            value={settings.registration.require_admin_approval}
                                            onChange={(value) =>
                                                update("registration.require_admin_approval", value)
                                            }
                                        />
                                        <ToggleField
                                            label="Allow guest checkout"
                                            hint="Shoppers may place orders without a customer account."
                                            value={settings.registration.allow_guest_checkout}
                                            onChange={(value) =>
                                                update("registration.allow_guest_checkout", value)
                                            }
                                        />
                                    </div>
                                </SettingsCard>

                                <SettingsCard title="Default Customer State">
                                    <div className="max-w-md">
                                        <InputSelect
                                            label="Default status after registration"
                                            value={settings.registration.default_customer_status}
                                            disabled={settings.registration.require_admin_approval}
                                            options={[
                                                { value: "active", label: "Active" },
                                                { value: "inactive", label: "Inactive" },
                                            ]}
                                            onChange={(value) =>
                                                update(
                                                    "registration.default_customer_status",
                                                    value
                                                )
                                            }
                                        />
                                    </div>
                                    <InfoAlert
                                        message={
                                            settings.registration.require_admin_approval
                                                ? "Administrator approval is enabled, so new accounts use Pending approval regardless of the default status."
                                                : "Inactive customers are created successfully but cannot sign in until an administrator activates them."
                                        }
                                    />
                                </SettingsCard>
                                <SettingsCard title="Phone Number Settings">
                                    <div className="space-y-4">
                                        <div className="grid gap-4 lg:grid-cols-2">
                                            <InputSelect
                                                label="Allowed phone countries"
                                                value={
                                                    settings.registration.phone_country.allowed_mode
                                                }
                                                options={[
                                                    {
                                                        value: "all",
                                                        label: "All configured countries",
                                                    },
                                                    {
                                                        value: "specific",
                                                        label: "Specific countries only",
                                                    },
                                                ]}
                                                onChange={(value) =>
                                                    update(
                                                        "registration.phone_country.allowed_mode",
                                                        value
                                                    )
                                                }
                                            />
                                            <div>
                                                <label className="mb-1.5 block text-sm font-medium text-cGray600">
                                                    Default phone country
                                                </label>
                                                <SearchableSelect
                                                    value={
                                                        settings.registration.phone_country
                                                            .default_country || ""
                                                    }
                                                    options={phoneCountries.map((country) => ({
                                                        value: country.country_code,
                                                        label: country.name,
                                                        description: country.phone_code,
                                                        country_code: country.country_code,
                                                        image: country.image,
                                                        searchText: `${country.country_code} ${country.phone_code}`,
                                                    }))}
                                                    placeholder={`Use General default (${siteDefaultCountry})`}
                                                    searchPlaceholder="Search country, ISO or phone code..."
                                                    emptyText="No phone country found."
                                                    clearable
                                                    onChange={(value) =>
                                                        update(
                                                            "registration.phone_country.default_country",
                                                            value || null
                                                        )
                                                    }
                                                />
                                            </div>
                                        </div>
                                        {settings.registration.phone_country.allowed_mode ===
                                        "specific" ? (
                                            <div>
                                                <label className="mb-1.5 block text-sm font-medium text-cGray600">
                                                    Allowed countries{" "}
                                                    <span className="text-red-500">*</span>
                                                </label>
                                                <MultiSelectDropdown
                                                    name="allowed_phone_countries"
                                                    required
                                                    value={
                                                        settings.registration.phone_country
                                                            .allowed_countries
                                                    }
                                                    options={phoneCountries.map((country) => ({
                                                        value: country.country_code,
                                                        label: `${country.name} (${country.phone_code})`,
                                                        country_code: country.country_code,
                                                        image: country.image,
                                                        searchText: country.phone_code,
                                                    }))}
                                                    placeholder="Select allowed countries"
                                                    searchPlaceholder="Search country or phone code..."
                                                    onChange={(value) =>
                                                        update(
                                                            "registration.phone_country.allowed_countries",
                                                            value
                                                        )
                                                    }
                                                />
                                            </div>
                                        ) : null}
                                        <InfoAlert
                                            message={`Uses active Locations and General Default Country (${siteDefaultCountry}) unless overridden.`}
                                        />
                                    </div>
                                </SettingsCard>
                            </div>
                        </SettingsTabsContent>

                        <SettingsTabsContent value="contact">
                            <div className="space-y-5">
                                <SettingsCard title="Registration Fields & Login Methods">
                                    <div className="grid gap-4 lg:grid-cols-2">
                                        {[
                                            ["email", "Email address", "Email OTP"],
                                            ["phone", "Phone number", "Phone OTP"],
                                        ].map(([contact, label, otpLabel]) => {
                                            const mode = settings.registration[`${contact}_mode`];
                                            const hidden = mode === "disabled";
                                            const whatsAppReady =
                                                Boolean(communicationChannels.whatsapp) &&
                                                whatsAppAuthenticationTemplates.length > 0;
                                            const phoneOtpAvailable =
                                                Boolean(communicationChannels.sms) ||
                                                whatsAppReady;

                                            return (
                                                <div
                                                    key={contact}
                                                    className="space-y-3 rounded-xl border common-border-color bg-cGray50/30 p-4"
                                                >
                                                    <InputSelect
                                                        label={label}
                                                        value={mode}
                                                        options={CONTACT_MODE_OPTIONS}
                                                        onChange={(value) =>
                                                            updateContactMode(contact, value)
                                                        }
                                                    />
                                                    {hidden ? (
                                                        <p className="text-xs leading-5 text-cGray400">
                                                            Hidden from registration. Its password
                                                            and OTP login methods are automatically
                                                            disabled.
                                                        </p>
                                                    ) : (
                                                        <div className="space-y-2">
                                                            <p className="text-xs font-semibold uppercase tracking-wide text-cGray400">
                                                                Allowed sign-in methods
                                                            </p>
                                                            <ToggleField
                                                                label="Password"
                                                                hint={`Sign in using ${label.toLowerCase()} and password.`}
                                                                value={
                                                                    settings.authentication
                                                                        .password_login_enabled &&
                                                                    settings.authentication
                                                                        .password_identifiers[
                                                                        contact
                                                                    ]
                                                                }
                                                                onChange={(value) =>
                                                                    updateContactLoginMethod(
                                                                        contact,
                                                                        "password",
                                                                        value
                                                                    )
                                                                }
                                                            />
                                                            <ToggleField
                                                                label={otpLabel}
                                                                hint={
                                                                    contact === "email"
                                                                        ? communicationChannels.email
                                                                            ? "Email sender is configured."
                                                                            : "Requires an email sender under Communication settings."
                                                                        : phoneOtpAvailable
                                                                          ? "Customers can receive the code using an allowed phone delivery method."
                                                                          : "Configure SMS or WhatsApp with an approved Authentication template first."
                                                                }
                                                                value={
                                                                    settings.authentication
                                                                        .otp_login.enabled &&
                                                                    settings.authentication
                                                                        .otp_login.channels[contact]
                                                                }
                                                                disabled={
                                                                    contact === "email"
                                                                        ? !communicationChannels.email &&
                                                                          !(
                                                                              settings.authentication
                                                                                  .otp_login.enabled &&
                                                                              settings.authentication
                                                                                  .otp_login.channels
                                                                                  .email
                                                                          )
                                                                        : !phoneOtpAvailable &&
                                                                          !(
                                                                              settings.authentication
                                                                                  .otp_login.enabled &&
                                                                              settings.authentication
                                                                                  .otp_login.channels
                                                                                  .phone
                                                                          )
                                                                }
                                                                onChange={(value) =>
                                                                    updateContactLoginMethod(
                                                                        contact,
                                                                        "otp",
                                                                        value
                                                                    )
                                                                }
                                                            />
                                                            {contact === "phone" ? (
                                                                <div className="ml-2 space-y-2 border-l-2 border-cPrimary100 pl-3">
                                                                    <p className="text-xs font-semibold uppercase tracking-wide text-cGray400">
                                                                        Allowed delivery methods
                                                                    </p>
                                                                    <ToggleField
                                                                        label="SMS"
                                                                        hint={
                                                                            communicationChannels.sms
                                                                                ? "SMS sender is configured."
                                                                                : "Configure an SMS sender under Communication settings."
                                                                        }
                                                                        value={
                                                                            settings.authentication
                                                                                .otp_login
                                                                                .phone_delivery_channels
                                                                                .sms
                                                                        }
                                                                        disabled={
                                                                            !communicationChannels.sms &&
                                                                            !settings.authentication
                                                                                .otp_login
                                                                                .phone_delivery_channels
                                                                                .sms
                                                                        }
                                                                        onChange={(value) =>
                                                                            updatePhoneOtpDelivery(
                                                                                "sms",
                                                                                value
                                                                            )
                                                                        }
                                                                    />
                                                                    <ToggleField
                                                                        label="WhatsApp"
                                                                        hint={
                                                                            !communicationChannels.whatsapp
                                                                                ? "Configure a WhatsApp sender under Communication settings."
                                                                                : whatsAppAuthenticationTemplates.length ===
                                                                                    0
                                                                                  ? "Sync or submit an approved Authentication template first."
                                                                                  : "WhatsApp sender and Authentication template are ready."
                                                                        }
                                                                        value={
                                                                            settings.authentication
                                                                                .otp_login
                                                                                .phone_delivery_channels
                                                                                .whatsapp
                                                                        }
                                                                        disabled={
                                                                            !whatsAppReady &&
                                                                            !settings.authentication
                                                                                .otp_login
                                                                                .phone_delivery_channels
                                                                                .whatsapp
                                                                        }
                                                                        onChange={(value) =>
                                                                            updatePhoneOtpDelivery(
                                                                                "whatsapp",
                                                                                value
                                                                            )
                                                                        }
                                                                    />
                                                                    {settings.authentication
                                                                        .otp_login
                                                                        .phone_delivery_channels
                                                                        .whatsapp ? (
                                                                        <InputSelect
                                                                            label="WhatsApp Authentication template"
                                                                            required
                                                                            value={
                                                                                settings
                                                                                    .authentication
                                                                                    .otp_login
                                                                                    .whatsapp_template_id ||
                                                                                ""
                                                                            }
                                                                            options={whatsAppAuthenticationTemplates.map(
                                                                                (
                                                                                    template
                                                                                ) => ({
                                                                                    value: template.id,
                                                                                    label:
                                                                                        template.name +
                                                                                        " (" +
                                                                                        template.language +
                                                                                        ")",
                                                                                })
                                                                            )}
                                                                            onChange={(value) =>
                                                                                update(
                                                                                    "authentication.otp_login.whatsapp_template_id",
                                                                                    Number(value)
                                                                                )
                                                                            }
                                                                        />
                                                                    ) : null}
                                                                    {settings.authentication
                                                                        .otp_login
                                                                        .phone_delivery_channels
                                                                        .sms &&
                                                                    settings.authentication
                                                                        .otp_login
                                                                        .phone_delivery_channels
                                                                        .whatsapp ? (
                                                                        <p className="text-xs leading-5 text-cGray400">
                                                                            Customers can choose SMS
                                                                            or WhatsApp for phone
                                                                            verification or login codes.
                                                                        </p>
                                                                    ) : null}
                                                                </div>
                                                            ) : null}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                    <RegistrationLoginCoverageAlert settings={settings} />
                                    {settings.authentication.otp_login.enabled ||
                                    (settings.profile.require_email_change_verification &&
                                        settings.registration.email_mode !== "disabled") ||
                                    (settings.profile.require_phone_change_verification &&
                                        settings.registration.phone_mode !== "disabled") ||
                                    settings.registration.require_phone_verification ? (
                                        <div className="mt-4 space-y-3 border-t common-border-color pt-4">
                                            <div>
                                                <p className="text-sm font-semibold text-cGray600">
                                                    One-time Code (OTP) Settings
                                                </p>
                                                <p className="mt-1 text-xs text-cGray400">
                                                    Shared by OTP login and profile contact
                                                    verification.
                                                </p>
                                            </div>
                                            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                                                <InputSelect
                                                    label="Code length"
                                                    required
                                                    value={
                                                        settings.authentication.otp_login
                                                            .code_length
                                                    }
                                                    options={includeCurrentOption(
                                                        OTP_CODE_LENGTH_OPTIONS,
                                                        settings.authentication.otp_login
                                                            .code_length,
                                                        `${settings.authentication.otp_login.code_length} digits (Current)`
                                                    )}
                                                    onChange={(value) =>
                                                        update(
                                                            "authentication.otp_login.code_length",
                                                            value
                                                        )
                                                    }
                                                />
                                                <InputSelect
                                                    label="Code expires after"
                                                    required
                                                    value={
                                                        settings.authentication.otp_login
                                                            .expires_minutes
                                                    }
                                                    options={includeCurrentOption(
                                                        OTP_EXPIRY_OPTIONS,
                                                        settings.authentication.otp_login
                                                            .expires_minutes,
                                                        `${settings.authentication.otp_login.expires_minutes} minutes (Current)`
                                                    )}
                                                    onChange={(value) =>
                                                        update(
                                                            "authentication.otp_login.expires_minutes",
                                                            value
                                                        )
                                                    }
                                                />
                                                <InputSelect
                                                    label="Resend available after"
                                                    required
                                                    value={
                                                        settings.authentication.otp_login
                                                            .resend_seconds
                                                    }
                                                    options={includeCurrentOption(
                                                        OTP_RESEND_OPTIONS,
                                                        settings.authentication.otp_login
                                                            .resend_seconds,
                                                        `${settings.authentication.otp_login.resend_seconds} seconds (Current)`
                                                    )}
                                                    onChange={(value) =>
                                                        update(
                                                            "authentication.otp_login.resend_seconds",
                                                            value
                                                        )
                                                    }
                                                />
                                                <InputSelect
                                                    label="Maximum verification attempts"
                                                    required
                                                    value={
                                                        settings.authentication.otp_login
                                                            .max_attempts
                                                    }
                                                    options={includeCurrentOption(
                                                        OTP_ATTEMPT_OPTIONS,
                                                        settings.authentication.otp_login
                                                            .max_attempts,
                                                        `${settings.authentication.otp_login.max_attempts} attempts (Current)`
                                                    )}
                                                    onChange={(value) =>
                                                        update(
                                                            "authentication.otp_login.max_attempts",
                                                            value
                                                        )
                                                    }
                                                />
                                            </div>
                                        </div>
                                    ) : null}
                                </SettingsCard>
                            </div>
                        </SettingsTabsContent>

                        <SettingsTabsContent value="social">
                            <div className="space-y-5">
                                <SettingsCard title="Social Login">
                                    <div className="grid gap-4">
                                        <SettingsTabs
                                            items={[
                                                {
                                                    value: "google",
                                                    label: "Google",
                                                    icon: Share2,
                                                    badge: settings.authentication.social_login
                                                        .providers.google
                                                        ? "On"
                                                        : "Off",
                                                },
                                                {
                                                    value: "facebook",
                                                    label: "Facebook",
                                                    icon: Share2,
                                                    badge: settings.authentication.social_login
                                                        .providers.facebook
                                                        ? "On"
                                                        : "Off",
                                                },
                                            ]}
                                            value={socialProviderTab}
                                            onValueChange={setSocialProviderTab}
                                            listClassName="!static"
                                        >
                                            {[
                                                { provider: "google", label: "Google" },
                                                { provider: "facebook", label: "Facebook" },
                                            ].map(({ provider, label }) => {
                                                const enabled =
                                                    settings.authentication.social_login.providers[
                                                        provider
                                                    ];

                                                return (
                                                    <SettingsTabsContent
                                                        key={provider}
                                                        value={provider}
                                                    >
                                                        <div className="space-y-4">
                                                            <ToggleField
                                                                label={`Enable ${label} login`}
                                                                hint={`Show ${label} as a sign-in option on the customer portal.`}
                                                                value={enabled}
                                                                onChange={(value) =>
                                                                    updateSocialProvider(
                                                                        provider,
                                                                        value
                                                                    )
                                                                }
                                                            />
                                                            {enabled ? (
                                                                <OAuthCredentialFields
                                                                    provider={provider}
                                                                    label={label}
                                                                    credentials={
                                                                        settings.authentication
                                                                            .social_login
                                                                            .credentials[provider]
                                                                    }
                                                                    configuration={
                                                                        providerConfiguration[
                                                                            provider
                                                                        ]
                                                                    }
                                                                    onChange={update}
                                                                />
                                                            ) : (
                                                                <InfoAlert
                                                                    message={`Enable ${label} login to configure its Client ID, Client Secret, and callback URL.`}
                                                                />
                                                            )}
                                                        </div>
                                                    </SettingsTabsContent>
                                                );
                                            })}
                                        </SettingsTabs>
                                    </div>
                                </SettingsCard>
                            </div>
                        </SettingsTabsContent>

                        <SettingsTabsContent value="password">
                            <div className="space-y-5">
                                <SettingsCard title="Profile Contact Changes">
                                    <div className="grid gap-4 lg:grid-cols-2">
                                        <ToggleField
                                            label="Verify new email before change"
                                            hint={
                                                settings.registration.require_email_verification
                                                    ? "Required because customer email verification is enabled."
                                                    : "Send an OTP to the new email and update it only after successful verification."
                                            }
                                            value={settings.profile.require_email_change_verification}
                                            disabled={settings.registration.require_email_verification}
                                            onChange={(value) =>
                                                update(
                                                    "profile.require_email_change_verification",
                                                    value
                                                )
                                            }
                                        />
                                        <ToggleField
                                            label="Verify new phone before change"
                                            hint={
                                                settings.registration.require_phone_verification
                                                    ? "Required because customer phone verification is enabled."
                                                    : "Send an OTP by the configured SMS or WhatsApp channel before updating the phone."
                                            }
                                            value={settings.profile.require_phone_change_verification}
                                            disabled={settings.registration.require_phone_verification}
                                            onChange={(value) =>
                                                update(
                                                    "profile.require_phone_change_verification",
                                                    value
                                                )
                                            }
                                        />
                                    </div>
                                </SettingsCard>
                                <SettingsCard title="Password Rules">
                                    <div className="space-y-4">
                                        <div className="grid gap-4 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
                                            <div className="rounded-xl border common-border-color bg-slate-50/60 p-4">
                                                <CommonInput
                                                    label="Minimum password length"
                                                    type="number"
                                                    min={MINIMUM_PASSWORD_LENGTH}
                                                    max={MAXIMUM_CONFIGURABLE_MINIMUM}
                                                    required
                                                    value={
                                                        settings.authentication.password_rules
                                                            .min_length
                                                    }
                                                    onChange={(event) =>
                                                        update(
                                                            "authentication.password_rules.min_length",
                                                            Math.max(
                                                                MINIMUM_PASSWORD_LENGTH,
                                                                Math.min(
                                                                    MAXIMUM_CONFIGURABLE_MINIMUM,
                                                                    Number(event.target.value) ||
                                                                        MINIMUM_PASSWORD_LENGTH
                                                                )
                                                            )
                                                        )
                                                    }
                                                />
                                                <p className="mt-2 text-xs leading-5 text-slate-500">
                                                    The required minimum can be set from{" "}
                                                    {MINIMUM_PASSWORD_LENGTH} to{" "}
                                                    {MAXIMUM_CONFIGURABLE_MINIMUM} characters.
                                                    Customers may still use longer passwords; 8 or
                                                    more is recommended.
                                                </p>
                                            </div>
                                            <div className="grid gap-3 sm:grid-cols-2">
                                                {[
                                                    [
                                                        "require_uppercase",
                                                        "Require uppercase",
                                                        "Must include at least one A–Z letter.",
                                                    ],
                                                    [
                                                        "require_lowercase",
                                                        "Require lowercase",
                                                        "Must include at least one a–z letter.",
                                                    ],
                                                    [
                                                        "require_number",
                                                        "Require number",
                                                        "Must include at least one digit from 0–9.",
                                                    ],
                                                    [
                                                        "require_symbol",
                                                        "Require symbol",
                                                        "Must include a special character such as !, @, # or $.",
                                                    ],
                                                ].map(([key, label, hint]) => (
                                                    <ToggleField
                                                        key={key}
                                                        label={label}
                                                        hint={hint}
                                                        value={
                                                            settings.authentication.password_rules[
                                                                key
                                                            ]
                                                        }
                                                        onChange={(value) =>
                                                            update(
                                                                `authentication.password_rules.${key}`,
                                                                value
                                                            )
                                                        }
                                                    />
                                                ))}
                                            </div>
                                        </div>
                                        <InfoAlert
                                            message={passwordPolicySummary(
                                                settings.authentication.password_rules
                                            )}
                                        />
                                    </div>
                                </SettingsCard>
                                <div className="space-y-5">
                                    <SettingsCard title="Login Attempt Limit">
                                        <div className="space-y-4">
                                            <div className="grid gap-4 sm:grid-cols-2">
                                                <div>
                                                    <CommonInput
                                                        label="Maximum failed attempts"
                                                        type="number"
                                                        min={MINIMUM_LOGIN_ATTEMPTS}
                                                        max={MAXIMUM_LOGIN_ATTEMPTS}
                                                        required
                                                        value={
                                                            settings.authentication.login_limit
                                                                .max_attempts
                                                        }
                                                        onChange={(event) =>
                                                            update(
                                                                "authentication.login_limit.max_attempts",
                                                                clampNumber(
                                                                    event.target.value,
                                                                    MINIMUM_LOGIN_ATTEMPTS,
                                                                    MAXIMUM_LOGIN_ATTEMPTS
                                                                )
                                                            )
                                                        }
                                                    />
                                                    <p className="mt-1.5 text-xs text-slate-500">
                                                        Allowed: {MINIMUM_LOGIN_ATTEMPTS}–
                                                        {MAXIMUM_LOGIN_ATTEMPTS} failed attempts.
                                                    </p>
                                                </div>
                                                <div>
                                                    <CommonInput
                                                        label="Lockout window (minutes)"
                                                        type="number"
                                                        min={MINIMUM_LOCKOUT_MINUTES}
                                                        max={MAXIMUM_LOCKOUT_MINUTES}
                                                        required
                                                        value={
                                                            settings.authentication.login_limit
                                                                .decay_minutes
                                                        }
                                                        onChange={(event) =>
                                                            update(
                                                                "authentication.login_limit.decay_minutes",
                                                                clampNumber(
                                                                    event.target.value,
                                                                    MINIMUM_LOCKOUT_MINUTES,
                                                                    MAXIMUM_LOCKOUT_MINUTES
                                                                )
                                                            )
                                                        }
                                                    />
                                                    <p className="mt-1.5 text-xs text-slate-500">
                                                        Allowed: {MINIMUM_LOCKOUT_MINUTES}–
                                                        {MAXIMUM_LOCKOUT_MINUTES} minutes.
                                                    </p>
                                                </div>
                                            </div>
                                            <InfoAlert
                                                message={`After ${settings.authentication.login_limit.max_attempts} failed password attempts, further attempts from that customer identifier and IP are limited for ${settings.authentication.login_limit.decay_minutes} minute(s).`}
                                            />
                                        </div>
                                    </SettingsCard>
                                </div>
                            </div>
                        </SettingsTabsContent>
                    </SettingsTabs>
                </SettingsTabsContent>

                <SettingsTabsContent value="order-support">
                    <OrderContactSettings
                        contact={settings.booking_contact}
                        onChange={(key, value) => update(`booking_contact.${key}`, value)}
                    />
                </SettingsTabsContent>
            </SettingsTabs>

            <div className="sticky bottom-0 z-20 flex items-center gap-2 border-t bg-white/95 px-4 py-3 shadow-[0_-10px_30px_-24px_rgba(15,23,42,0.45)] backdrop-blur">
                <SecondaryButton
                    label="Reset"
                    leftSvgIcon={<RefreshCcw size={16} />}
                    onClick={() => setSettings(originalSettings)}
                    isDisabled={!isDirty || saving}
                />
                <CommonButton
                    label="Save Changes"
                    loadingText="Saving..."
                    onClick={saveSettings}
                    isDisabled={!isDirty || !formValidation.valid}
                    isLoading={saving}
                />
            </div>
        </div>
    );
}

/** WhatsApp and Call buttons on every order page of the customer account; empty numbers use the site's. The stored key stays `booking_contact`. */
function OrderContactSettings({ contact, onChange }) {
    const preview = String(contact.whatsapp_message || "").replaceAll("{order_number}", "ORD-000123");

    return (
        <div className="space-y-5">
            <SettingsCard title="Contact Buttons on Order Pages">
                <div className="space-y-4">
                    <InfoAlert message="Customers see these buttons on each order in their account, with or without the Support Tickets module. Leave a number empty to use the WhatsApp or phone number from General settings." />
                    <div className="grid gap-4 lg:grid-cols-2">
                        <div className="space-y-3">
                            <ToggleField
                                label="Chat on WhatsApp"
                                hint="Opens WhatsApp with the order number already written."
                                value={contact.whatsapp_enabled}
                                onChange={() => onChange("whatsapp_enabled", !contact.whatsapp_enabled)}
                            />
                            <CommonInput
                                label="WhatsApp number"
                                placeholder="Site WhatsApp number"
                                value={contact.whatsapp_number || ""}
                                disabled={!contact.whatsapp_enabled}
                                onChange={(event) => onChange("whatsapp_number", event.target.value)}
                            />
                        </div>
                        <div className="space-y-3">
                            <ToggleField
                                label="Call us"
                                hint="Starts a phone call on phones; shows the number on computers."
                                value={contact.call_enabled}
                                onChange={() => onChange("call_enabled", !contact.call_enabled)}
                            />
                            <CommonInput
                                label="Phone number"
                                placeholder="Site phone number"
                                value={contact.phone || ""}
                                disabled={!contact.call_enabled}
                                onChange={(event) => onChange("phone", event.target.value)}
                            />
                        </div>
                    </div>
                    <div>
                        <CommonInput
                            label="WhatsApp message"
                            value={contact.whatsapp_message || ""}
                            disabled={!contact.whatsapp_enabled}
                            onChange={(event) => onChange("whatsapp_message", event.target.value)}
                        />
                        <p className="mt-1.5 text-xs text-slate-500">
                            {"{order_number}"} becomes the order number. Preview: “{preview}”
                        </p>
                    </div>
                </div>
            </SettingsCard>
        </div>
    );
}

function ToggleField({ label, hint = "", value, onChange, disabled = false }) {
    return (
        <div className="flex min-h-16 items-center justify-between gap-4 rounded-xl border common-border-color px-4 py-3">
            <div className="space-y-0.5">
                <p className="text-sm font-semibold text-cGray600">{label}</p>
                {hint ? <p className="text-xs text-cGray400">{hint}</p> : null}
            </div>
            <ToggleButton isActive={Boolean(value)} onClick={onChange} disabled={disabled} />
        </div>
    );
}

function RegistrationLoginCoverageAlert({ settings }) {
    const coverage = registrationLoginCoverage(settings);

    if (!settings.registration.enabled) {
        return (
            <InfoAlert message="Customer registration is disabled, so login coverage is not required." />
        );
    }

    if (coverage.valid) {
        return (
            <InfoAlert
                message={
                    coverage.socialOnly
                        ? coverage.message
                        : "Safe setup: every customer created by this registration form has at least one matching sign-in method."
                }
            />
        );
    }

    return (
        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-sm font-medium text-amber-800">
            {coverage.message}
        </div>
    );
}

function OAuthCredentialFields({ provider, label, credentials, configuration = {}, onChange }) {
    const callbackUrl = configuration.redirect_uri || "";
    const secretSaved = Boolean(configuration.client_secret_configured);
    const providerConsoleUrl =
        provider === "google"
            ? "https://console.cloud.google.com/apis/credentials"
            : "https://developers.facebook.com/apps/";

    return (
        <div className="space-y-4 rounded-xl border border-cGray200 bg-cGray50/40 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                    <p className="text-sm font-bold text-cGray700">{label} OAuth credentials</p>
                    <p className="mt-1 text-xs text-cGray400">
                        Copy the callback URL, create a Web OAuth app, then paste its credentials.
                    </p>
                </div>
                <a
                    href={providerConsoleUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-cPrimary600 hover:text-cPrimary700"
                >
                    Open {label} Console <ExternalLink size={13} />
                </a>
            </div>
            <div>
                <p className="mt-1 text-xs text-cGray400">
                    The Client Secret is encrypted before storage and is never displayed again.
                </p>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
                <CommonInput
                    label="Client ID"
                    value={credentials.client_id}
                    placeholder={`Enter ${label} Client ID`}
                    onChange={(event) =>
                        onChange(
                            `authentication.social_login.credentials.${provider}.client_id`,
                            event.target.value
                        )
                    }
                />
                <CommonInput
                    label="Client Secret"
                    type="password"
                    value={credentials.client_secret}
                    placeholder={
                        secretSaved
                            ? "Saved securely — leave blank to keep it"
                            : `Enter ${label} Client Secret`
                    }
                    autoComplete="new-password"
                    onChange={(event) =>
                        onChange(
                            `authentication.social_login.credentials.${provider}.client_secret`,
                            event.target.value
                        )
                    }
                />
            </div>
            <div>
                <p className="mb-1.5 text-xs font-semibold text-cGray600">Callback URL</p>
                <div className="flex items-center gap-2 rounded-lg border common-border-color bg-white p-2">
                    <code className="min-w-0 flex-1 select-all overflow-x-auto px-1 text-xs text-cGray600">
                        {callbackUrl}
                    </code>
                    <ClipboardCopyButton
                        text={callbackUrl}
                        errorMessage="Unable to copy automatically. Select and copy the URL manually."
                        className="h-8 shrink-0 rounded-md border common-border-color px-2.5 text-xs font-semibold text-cGray600 hover:bg-cGray50"
                    />
                </div>
                <p className="mt-1.5 text-xs text-cGray400">
                    Paste this exact URL into the provider&apos;s authorized redirect/callback URL
                    field.
                </p>
            </div>
        </div>
    );
}

function setAtPath(source, path, value) {
    const keys = path.split(".");
    const result = structuredClone(source);
    let target = result;

    keys.slice(0, -1).forEach((key) => {
        target = target[key];
    });
    target[keys.at(-1)] = value;

    return result;
}

const CONTACT_MODE_OPTIONS = [
    { value: "required", label: "Required" },
    { value: "optional", label: "Optional" },
    { value: "disabled", label: "Disabled / hidden" },
];

function ensureRegistrationLoginCoverage(settings, preferredContact) {
    if (!settings.registration.enabled) return settings;

    let coverage = registrationLoginCoverage(settings);
    if (coverage.socialOnly) return settings;

    let remainingFixes = 2;
    while (!coverage.valid && coverage.missingContacts.length > 0 && remainingFixes > 0) {
        const contact = coverage.missingContacts.includes(preferredContact)
            ? preferredContact
            : coverage.missingContacts[0];

        settings.authentication.password_login_enabled = true;
        settings.authentication.password_identifiers[contact] = true;
        coverage = registrationLoginCoverage(settings);
        remainingFixes -= 1;
    }

    return settings;
}

function registrationLoginCoverage(settings) {
    const contacts = ["email", "phone"];
    const visibleContacts = contacts.filter(
        (contact) => settings.registration[`${contact}_mode`] !== "disabled"
    );
    const requiredContacts = visibleContacts.filter(
        (contact) => settings.registration[`${contact}_mode`] === "required"
    );
    const hasLogin = (contact) =>
        (settings.authentication.password_login_enabled &&
            settings.authentication.password_identifiers[contact]) ||
        (settings.authentication.otp_login.enabled &&
            settings.authentication.otp_login.channels[contact]);
    const directLoginEnabled =
        settings.authentication.password_login_enabled || settings.authentication.otp_login.enabled;
    const socialLoginEnabled =
        settings.authentication.social_login.enabled &&
        Object.values(settings.authentication.social_login.providers).some(Boolean);

    if (!directLoginEnabled) {
        return {
            valid: socialLoginEnabled,
            socialOnly: socialLoginEnabled,
            missingContacts: [],
            message: socialLoginEnabled
                ? "Social-only setup: customers create and access accounts through an enabled social provider; the normal registration form is hidden."
                : "Enable Password, One-time Code, or at least one Social Login provider.",
        };
    }

    if (visibleContacts.length === 0) {
        return {
            valid: false,
            missingContacts: contacts,
            message: "Keep at least one registration contact available.",
        };
    }

    if (requiredContacts.length > 0) {
        if (requiredContacts.some(hasLogin)) {
            return { valid: true, missingContacts: [], message: "" };
        }

        return {
            valid: false,
            missingContacts: requiredContacts,
            message: `Enable Password or OTP login for at least one required contact: ${requiredContacts.join(" or ")}.`,
        };
    }

    const missingContacts = visibleContacts.filter((contact) => !hasLogin(contact));

    return {
        valid: missingContacts.length === 0,
        missingContacts,
        message:
            missingContacts.length > 0
                ? `Because all contact fields are optional, enable Password or OTP login for each possible identifier: ${missingContacts.join(" and ")}.`
                : "",
    };
}

function authenticationMethodCount(settings) {
    return [
        settings.authentication.password_login_enabled,
        settings.authentication.otp_login.enabled,
        settings.authentication.social_login.enabled &&
            Object.values(settings.authentication.social_login.providers).some(Boolean),
    ].filter(Boolean).length;
}

function settingsFormValidation(settings) {
    if (authenticationMethodCount(settings) === 0) {
        return {
            valid: false,
            message: "Enable Password, One-time Code, or at least one Social Login provider.",
        };
    }

    if (settings.registration.enabled) {
        const coverage = registrationLoginCoverage(settings);
        if (!coverage.valid) return coverage;
    }

    if (
        (settings.authentication.otp_login.enabled &&
            settings.authentication.otp_login.channels.phone) ||
        settings.registration.require_phone_verification ||
        (settings.profile.require_phone_change_verification &&
            settings.registration.phone_mode !== "disabled")
    ) {
        const delivery =
            settings.authentication.otp_login.phone_delivery_channels || {};

        if (!delivery.sms && !delivery.whatsapp) {
            return {
                valid: false,
                message: "Enable SMS or WhatsApp for Phone OTP delivery.",
            };
        }

        if (
            delivery.whatsapp &&
            !settings.authentication.otp_login.whatsapp_template_id
        ) {
            return {
                valid: false,
                message: "Choose an approved WhatsApp Authentication template.",
            };
        }
    }

    if (
        settings.registration.require_email_verification &&
        settings.registration.email_mode !== "required"
    ) {
        return {
            valid: false,
            message: "Email must be required when email verification is enabled.",
        };
    }

    if (
        settings.registration.require_email_verification &&
        !settings.profile.require_email_change_verification
    ) {
        return {
            valid: false,
            message:
                "Email change verification must stay enabled while customer email verification is required.",
        };
    }

    if (
        settings.registration.require_phone_verification &&
        settings.registration.phone_mode === "disabled"
    ) {
        return {
            valid: false,
            message: "Phone cannot be disabled while phone verification is enabled.",
        };
    }

    if (
        settings.registration.require_phone_verification &&
        !settings.profile.require_phone_change_verification
    ) {
        return {
            valid: false,
            message:
                "Phone change verification must stay enabled while customer phone verification is required.",
        };
    }

    return { valid: true, message: "" };
}

function passwordPolicySummary(rules) {
    const requirements = [`at least ${rules.min_length} characters`];

    if (rules.require_uppercase) requirements.push("one uppercase letter");
    if (rules.require_lowercase) requirements.push("one lowercase letter");
    if (rules.require_number) requirements.push("one number");
    if (rules.require_symbol) requirements.push("one symbol");

    return `Current customer password policy: ${requirements.join(", ")}.`;
}

function clampNumber(value, min, max) {
    return Math.max(min, Math.min(max, Number(value) || min));
}

function includeCurrentOption(options, value, label) {
    if (options.some((option) => String(option.value) === String(value))) {
        return options;
    }

    return [{ value, label }, ...options];
}
