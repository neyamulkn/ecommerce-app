import { Building2, Globe2, Phone, RefreshCcw } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";


import InfoAlert from "@/backend/components/alert/InfoAlert";
import CommonButton from "@/backend/components/button/Button";
import SecondaryButton from "@/backend/components/button/SecondaryButton";
import CommonInput from "@/backend/components/input/CommonInput";
import CurrencySelect from "@/backend/components/input/CurrencySelect";
import InputLabel from "@/backend/components/input/InputLabel";
import InputSelect from "@/backend/components/input/InputSelect";
import LanguageSelect from "@/backend/components/input/LanguageSelect";
import LocationSelect from "@/backend/components/input/LocationSelect";
import TimezoneSelect from "@/backend/components/input/TimezoneSelect";
import { normalizeBusinessHours } from "@/shared/businessHours";

import api from "@backend/api/axios";
import { useSettingsContext } from "@backend/contexts/SettingsContext";
import { useValidatorHook } from "@backend/hooks/useValidatorHook";
import {
    dateFormatOptions,
    formatDateTime,
    timeFormatOptions,
    timezoneOptions,
} from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";


import { SettingsCard, SettingsTabs, SettingsTabsContent } from "../components";
import BusinessHoursFields from "../components/BusinessHoursFields";

const DEFAULT_FORM = {
    site_url: "",
    site_name: "",
    site_tagline: "",
    company_legal_name: "",
    business_registration_number: "",
    tax_id: "",
    contact_email: "",
    support_email: "",
    sales_email: "",
    phone: "",
    whatsapp_number: "",
    emergency_contact_number: "",
    office_address: "",
    business_hours_enabled: false,
    business_hours: normalizeBusinessHours(),
    business_hours_exceptions: [],
};

const DEFAULT_UI_PREFERENCES = {
    businessTimezone: "UTC",
    currency: "",
    defaultCountry: "BD",
    defaultLanguage: "en",
    dateFormat: "M d, Y",
    timeFormat: "h:i A",
    compactMode: false,
    showAddressHints: true,
};

const generalSections = [
    { value: "company", label: "Business Info", icon: Building2, description: "" },
    { value: "contact", label: "Contact & Hours", icon: Phone, description: "" },
    { value: "regional", label: "Regional Settings", icon: Globe2, description: "" },
];

const sectionErrorFields = {
    company: [
        "site_name",
        "site_tagline",
        "company_legal_name",
        "business_registration_number",
        "tax_id",
        "office_address",
    ],
    contact: [
        "contact_email",
        "support_email",
        "sales_email",
        "phone",
        "whatsapp_number",
        "emergency_contact_number",
    ],
    regional: ["site_url", "business_timezone", "date_format", "time_format"],
};

export default function GeneralSettings() {
    const [searchParams, setSearchParams] = useSearchParams();
    const requestedSection = searchParams.get("section");
    const activeSection = generalSections.some(section => section.value === requestedSection)
        ? requestedSection : "company";
    const setActiveSection = useCallback((section) => {
        if (!generalSections.some(item => item.value === section)) return;
        setSearchParams(current => {
            const next = new URLSearchParams(current);
            next.set("tab", "general");
            next.set("section", section);
            return next;
        });
    }, [setSearchParams]);
    const formRef = useRef(null);
    const [form, setForm] = useState(DEFAULT_FORM);
    const [preferences, setPreferences] = useState(DEFAULT_UI_PREFERENCES);
    const [availableTimezoneOptions, setAvailableTimezoneOptions] = useState(timezoneOptions);
    const [originalPayload, setOriginalPayload] = useState(null);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const { refresh } = useSettingsContext();
    const { errors, setErrors, validateAllInputs, validateField } = useValidatorHook(formRef, [
        loading,
        activeSection,
    ]);

    const setFormValue = (key, value) => {
        setForm((prev) => ({ ...prev, [key]: value }));
        validateField(key, value);
    };

    const setPreferenceValue = (key, value) => {
        setPreferences((prev) => ({ ...prev, [key]: value }));
        validateField(preferenceFieldName(key), value);
    };

    const buildPayload = useCallback(() => {
        return {
            site_url: form.site_url.trim(),
            site_name: form.site_name.trim(),
            site_tagline: form.site_tagline.trim(),
            company_legal_name: form.company_legal_name.trim(),
            business_registration_number: form.business_registration_number.trim(),
            tax_id: form.tax_id.trim(),
            contact_email: form.contact_email.trim(),
            support_email: form.support_email.trim(),
            sales_email: form.sales_email.trim(),
            phone: form.phone.trim(),
            whatsapp_number: form.whatsapp_number.trim(),
            emergency_contact_number: form.emergency_contact_number.trim(),
            office_address: form.office_address.trim(),
            business_hours_enabled: form.business_hours_enabled,
            business_hours: form.business_hours,
            business_hours_exceptions: form.business_hours_exceptions,
            business_timezone: preferences.businessTimezone,
            currency: preferences.currency.toUpperCase(),
            default_country: preferences.defaultCountry,
            default_language: preferences.defaultLanguage,
            date_format: preferences.dateFormat,
            time_format: preferences.timeFormat,
            compact_mode: preferences.compactMode,
            show_address_hints: preferences.showAddressHints,
        };
    }, [form, preferences]);

    const isDirty = useMemo(() => {
        if (!originalPayload) {
            return false;
        }

        return serializePayload(buildPayload()) !== serializePayload(originalPayload);
    }, [buildPayload, originalPayload]);

    const applySettings = useCallback((settings = {}) => {
        setForm({
            site_url: settings.site_url || "",
            site_name: settings.site_name || "",
            site_tagline: settings.site_tagline || "",
            company_legal_name: settings.company_legal_name || "",
            business_registration_number: settings.business_registration_number || "",
            tax_id: settings.tax_id || "",
            contact_email: settings.contact_email || "",
            support_email: settings.support_email || "",
            sales_email: settings.sales_email || "",
            phone: settings.phone || "",
            whatsapp_number: settings.whatsapp_number || "",
            emergency_contact_number: settings.emergency_contact_number || "",
            office_address: settings.office_address || "",
            business_hours_enabled: Boolean(settings.business_hours_enabled),
            business_hours: normalizeBusinessHours(settings.business_hours),
            business_hours_exceptions: settings.business_hours_exceptions || [],
        });
        setPreferences({
            businessTimezone: settings.business_timezone || DEFAULT_UI_PREFERENCES.businessTimezone,
            currency: String(settings.currency || "").toUpperCase(),
            defaultCountry: settings.default_country || DEFAULT_UI_PREFERENCES.defaultCountry,
            defaultLanguage: settings.default_language || DEFAULT_UI_PREFERENCES.defaultLanguage,
            dateFormat: settings.date_format || DEFAULT_UI_PREFERENCES.dateFormat,
            timeFormat: settings.time_format || DEFAULT_UI_PREFERENCES.timeFormat,
            compactMode: Boolean(settings.compact_mode),
            showAddressHints:
                settings.show_address_hints ?? DEFAULT_UI_PREFERENCES.showAddressHints,
        });
        setOriginalPayload({
            site_url: settings.site_url || "",
            site_name: settings.site_name || "",
            site_tagline: settings.site_tagline || "",
            company_legal_name: settings.company_legal_name || "",
            business_registration_number: settings.business_registration_number || "",
            tax_id: settings.tax_id || "",
            contact_email: settings.contact_email || "",
            support_email: settings.support_email || "",
            sales_email: settings.sales_email || "",
            phone: settings.phone || "",
            whatsapp_number: settings.whatsapp_number || "",
            emergency_contact_number: settings.emergency_contact_number || "",
            office_address: settings.office_address || "",
            business_hours_enabled: Boolean(settings.business_hours_enabled),
            business_hours: normalizeBusinessHours(settings.business_hours),
            business_hours_exceptions: settings.business_hours_exceptions || [],
            business_timezone:
                settings.business_timezone || DEFAULT_UI_PREFERENCES.businessTimezone,
            currency: String(settings.currency || "").toUpperCase(),
            default_country: settings.default_country || DEFAULT_UI_PREFERENCES.defaultCountry,
            default_language: settings.default_language || DEFAULT_UI_PREFERENCES.defaultLanguage,
            date_format: settings.date_format || DEFAULT_UI_PREFERENCES.dateFormat,
            time_format: settings.time_format || DEFAULT_UI_PREFERENCES.timeFormat,
            compact_mode: Boolean(settings.compact_mode),
            show_address_hints:
                settings.show_address_hints ?? DEFAULT_UI_PREFERENCES.showAddressHints,
        });
    }, []);

    const loadSettings = useCallback(async () => {
        setLoading(true);
        try {
            const settingsResponse = await api.get("/settings/general");
            const settings = settingsResponse.data?.data || {};
            if (Array.isArray(settings.timezone_options) && settings.timezone_options.length > 0) {
                setAvailableTimezoneOptions(settings.timezone_options);
            }
            applySettings(settings);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to load general settings.");
        } finally {
            setLoading(false);
        }
    }, [applySettings]);

    useEffect(() => {
        loadSettings();
    }, [loadSettings]);

    const handleSave = useCallback(async () => {
        if (Object.keys(validateAllInputs()).length > 0) {
            toastNotify.error("Please fix general setting errors before saving.");
            return;
        }

        if (!isDirty) {
            toastNotify.info("No general setting changes to save.");
            return;
        }

        setSaving(true);
        try {
            const payload = buildPayload();
            const response = await api.put("/settings/general", payload);
            const saved = response.data?.data || payload;
            applySettings(saved);
            setErrors({});
            await refresh?.();
            toastNotify.success(response.data?.message || "General settings saved successfully.");
        } catch (error) {
            if (error.response?.status === 422) {
                setErrors(error.response?.data?.errors || {});
            }

            toastNotify.error(error.response?.data?.message || "Failed to save general settings.");
        } finally {
            setSaving(false);
        }
    }, [applySettings, buildPayload, isDirty, refresh, setErrors, validateAllInputs]);

    const handleReset = useCallback(() => {
        applySettings(originalPayload || {});
        setErrors({});
    }, [applySettings, originalPayload, setErrors]);

    const previewDate = useMemo(
        () =>
            formatPreviewDateTime(
                preferences.dateFormat,
                preferences.timeFormat,
                preferences.businessTimezone
            ),
        [preferences.businessTimezone, preferences.dateFormat, preferences.timeFormat]
    );

    const sectionHasError = useCallback(
        (section) => {
            return (sectionErrorFields[section] || []).some((field) => Boolean(errors[field]))
                || (section === "contact" && Object.keys(errors).some(key => key.startsWith("business_hours")));
        },
        [errors]
    );

    const generalTabItems = useMemo(() => {
        return generalSections.map((section) => ({
            ...section,
            hasError: sectionHasError(section.value),
        }));
    }, [sectionHasError]);

    return (
        <form ref={formRef} onSubmit={(event) => event.preventDefault()} className="space-y-6">
            <GeneralValidationFields form={form} preferences={preferences} />

            <SettingsTabs
                items={generalTabItems}
                value={activeSection}
                onValueChange={setActiveSection}
            >
                <SettingsTabsContent value="company">
                    <SettingsCard title="Business Profile">
                        <div className="grid gap-6 lg:grid-cols-2">
                            <CommonInput
                                label="Site Name"
                                name="site_name"
                                required
                                tooltipText="Displayed in browser tabs, dashboards, and customer-facing pages."
                                value={form.site_name}
                                onChange={(event) => setFormValue("site_name", event.target.value)}
                                error={Boolean(errors.site_name)}
                                errorMessage={errors.site_name}
                            />
                            <CommonInput
                                label="Site Tagline"
                                name="site_tagline"
                                tooltipText="Short brand line used in page metadata, emails, and public brand placements."
                                placeholder="Shopping made simple"
                                value={form.site_tagline}
                                onChange={(event) =>
                                    setFormValue("site_tagline", event.target.value)
                                }
                                error={Boolean(errors.site_tagline)}
                                errorMessage={errors.site_tagline}
                            />
                            <CommonInput
                                label="Company Legal Name"
                                name="company_legal_name"
                                tooltipText="Used for legal documents, invoices, and official business records."
                                placeholder="Registered company name"
                                value={form.company_legal_name}
                                onChange={(event) =>
                                    setFormValue("company_legal_name", event.target.value)
                                }
                                error={Boolean(errors.company_legal_name)}
                                errorMessage={errors.company_legal_name}
                            />
                            <CommonInput
                                label="Business Registration No."
                                name="business_registration_number"
                                tooltipText="Official registration or trade license number for business documents."
                                placeholder="Trade license or registration number"
                                value={form.business_registration_number}
                                onChange={(event) =>
                                    setFormValue("business_registration_number", event.target.value)
                                }
                                error={Boolean(errors.business_registration_number)}
                                errorMessage={errors.business_registration_number}
                            />
                            <CommonInput
                                label="Tax / VAT ID"
                                name="tax_id"
                                tooltipText="Used where invoices, quotes, and official documents need tax identity."
                                placeholder="BIN, VAT, or tax identification number"
                                value={form.tax_id}
                                onChange={(event) => setFormValue("tax_id", event.target.value)}
                                error={Boolean(errors.tax_id)}
                                errorMessage={errors.tax_id}
                            />
                            <div className="lg:col-span-2">
                                <CommonInput
                                    label="Office Address"
                                    name="office_address"
                                    tooltipText="Displayed in support, legal, and organization profile sections."
                                    placeholder="123 Main St, City, Country"
                                    value={form.office_address}
                                    onChange={(event) =>
                                        setFormValue("office_address", event.target.value)
                                    }
                                    error={Boolean(errors.office_address)}
                                    errorMessage={errors.office_address}
                                    textarea
                                    rows={3}
                                />
                            </div>
                        </div>
                    </SettingsCard>
                </SettingsTabsContent>

                <SettingsTabsContent value="contact">
                    <SettingsCard title="Contact Info">
                        <div className="grid gap-6 lg:grid-cols-2">
                            <CommonInput
                                label="Contact Email"
                                name="contact_email"
                                tooltipText="Primary business email for general customer contact."
                                type="email"
                                placeholder="info@example.com"
                                value={form.contact_email}
                                onChange={(event) =>
                                    setFormValue("contact_email", event.target.value)
                                }
                                error={Boolean(errors.contact_email)}
                                errorMessage={errors.contact_email}
                            />
                            <CommonInput
                                label="Support Email"
                                name="support_email"
                                tooltipText="Email used for customer service, order support, and help requests."
                                type="email"
                                placeholder="support@example.com"
                                value={form.support_email}
                                onChange={(event) =>
                                    setFormValue("support_email", event.target.value)
                                }
                                error={Boolean(errors.support_email)}
                                errorMessage={errors.support_email}
                            />
                            <CommonInput
                                label="Sales Email"
                                name="sales_email"
                                tooltipText="Email used for inquiries, quotes, and new order requests."
                                type="email"
                                placeholder="sales@example.com"
                                value={form.sales_email}
                                onChange={(event) =>
                                    setFormValue("sales_email", event.target.value)
                                }
                                error={Boolean(errors.sales_email)}
                                errorMessage={errors.sales_email}
                            />
                            <CommonInput
                                label="Phone Number"
                                name="phone"
                                tooltipText="Primary phone number shown in business contact areas."
                                placeholder="+8801XXXXXXXXX"
                                value={form.phone}
                                onChange={(event) => setFormValue("phone", event.target.value)}
                                error={Boolean(errors.phone)}
                                errorMessage={errors.phone}
                            />
                            <CommonInput
                                label="WhatsApp Number"
                                name="whatsapp_number"
                                tooltipText="Direct WhatsApp number for sales and customer communication."
                                placeholder="+8801XXXXXXXXX"
                                value={form.whatsapp_number}
                                onChange={(event) =>
                                    setFormValue("whatsapp_number", event.target.value)
                                }
                                error={Boolean(errors.whatsapp_number)}
                                errorMessage={errors.whatsapp_number}
                            />
                            <CommonInput
                                label="Emergency Contact Number"
                                name="emergency_contact_number"
                                tooltipText="Urgent support number for active orders, deliveries, and returns."
                                placeholder="+8801XXXXXXXXX"
                                value={form.emergency_contact_number}
                                onChange={(event) =>
                                    setFormValue("emergency_contact_number", event.target.value)
                                }
                                error={Boolean(errors.emergency_contact_number)}
                                errorMessage={errors.emergency_contact_number}
                            />
                        </div>
                    </SettingsCard>
                    <BusinessHoursFields enabled={form.business_hours_enabled} hours={form.business_hours}
                        timezone={preferences.businessTimezone} errors={errors}
                        onTimezoneChange={() => setActiveSection("regional")}
                        exceptions={form.business_hours_exceptions}
                        onExceptionsChange={value => setFormValue("business_hours_exceptions", value)}
                        onEnabledChange={value => setFormValue("business_hours_enabled", value)}
                        onChange={(day, values) => setForm(current => ({ ...current, business_hours: {
                            ...current.business_hours, [day]: { ...current.business_hours[day], ...values },
                        } }))} />
                </SettingsTabsContent>

                <SettingsTabsContent value="regional">
                    <SettingsCard title="Regional Preferences">
                        <div className="grid gap-6 lg:grid-cols-2">
                            <TimezoneSelect
                                label="Business Timezone"
                                placeholder="Select Timezone"
                                tooltipText="Used by every admin and staff member for schedules, reports, and operational dates."
                                value={preferences.businessTimezone}
                                onChange={(value) => setPreferenceValue("businessTimezone", value)}
                                options={availableTimezoneOptions}
                                isCloseable={false}
                                error={Boolean(errors.business_timezone)}
                            />
                            <HiddenValidationInput
                                name="business_timezone"
                                value={preferences.businessTimezone}
                                required
                                error="Business timezone is required"
                            />
                            <CurrencySelect
                                label="Default Currency"
                                tooltipText="Used as the default money format across orders, reports, and admin displays."
                                placeholder="Select Currency"
                                value={preferences.currency}
                                onChange={(value) => setPreferenceValue("currency", value)}
                                isCloseable={false}
                            />
                            <HiddenValidationInput name="currency" value={preferences.currency} />
                            <div className="w-full">
                                <InputLabel
                                    label="Default Country"
                                    tooltipText="Used for address, phone, customer, and location defaults."
                                />
                                <LocationSelect
                                    type="country"
                                    valueMode="code"
                                    value={preferences.defaultCountry}
                                    onChange={(value) =>
                                        setPreferenceValue("defaultCountry", value)
                                    }
                                    clearable={false}
                                />
                            </div>
                            <HiddenValidationInput
                                name="default_country"
                                value={preferences.defaultCountry}
                            />
                            <LanguageSelect
                                label="Default Language"
                                placeholder="Select language"
                                tooltipText="Used as the default communication language where module-level language is not set."
                                value={preferences.defaultLanguage}
                                onChange={(value) => setPreferenceValue("defaultLanguage", value)}
                                isCloseable={false}
                            />
                            <HiddenValidationInput
                                name="default_language"
                                value={preferences.defaultLanguage}
                            />
                            <InputSelect
                                label="Date Format"
                                placeholder="Select date format"
                                tooltipText="Used for admin tables, CRM timelines, reports, and activity dates."
                                value={preferences.dateFormat}
                                onChange={(value) => setPreferenceValue("dateFormat", value)}
                                options={dateFormatOptions}
                                error={Boolean(errors.date_format)}
                            />
                            <HiddenValidationInput
                                name="date_format"
                                value={preferences.dateFormat}
                                required
                                error="Date format is required"
                            />
                            <InputSelect
                                label="Time Format"
                                placeholder="Select time format"
                                tooltipText="Used together with date format for admin date/time display."
                                value={preferences.timeFormat}
                                onChange={(value) => setPreferenceValue("timeFormat", value)}
                                options={timeFormatOptions}
                                error={Boolean(errors.time_format)}
                            />
                            <HiddenValidationInput
                                name="time_format"
                                value={preferences.timeFormat}
                                required
                                error="Time format is required"
                            />

                            <div className="rounded-xl border border-cPrimary100 bg-cPrimary50/40 px-4 py-3 lg:col-span-2">
                                <p className="text-xs font-semibold uppercase tracking-wide text-cPrimary700">
                                    Date & Time Preview
                                </p>
                                <p className="mt-1 text-sm font-semibold text-cPageTitle">
                                    {previewDate}
                                </p>
                                <p className="mt-1 text-xs text-cGray500">
                                    This format is used by shared admin helpers and CRM activity
                                    timeline.
                                </p>
                            </div>
                        </div>
                        <InfoAlert message="Note: Regional preferences will apply to all users." />
                    </SettingsCard>
                </SettingsTabsContent>


            </SettingsTabs>

            <div className="sticky bottom-0 z-20 mt-6 flex items-center justify-start gap-2 border-t bg-white/95 px-4 py-3 shadow-[0_-10px_30px_-24px_rgba(15,23,42,0.45)] backdrop-blur">
                <SecondaryButton
                    label="Reset"
                    leftSvgIcon={<RefreshCcw size={16} />}
                    onClick={handleReset}
                    isDisabled={!isDirty || saving || loading}
                />
                <CommonButton
                    label="Save Changes"
                    loadingText="Saving..."
                    onClick={handleSave}
                    isDisabled={!isDirty || Object.keys(errors).length > 0 || loading}
                    isLoading={saving}
                />
            </div>
        </form>
    );
}

function serializePayload(payload) {
    return JSON.stringify(payload || {});
}

function GeneralValidationFields({ form, preferences }) {
    return (
        <div className="hidden" aria-hidden="true">
            <input name="site_url" type="url" value={form.site_url} readOnly />
            <input
                name="site_name"
                value={form.site_name}
                required
                data-error="Site name is required"
                readOnly
            />
            <input name="site_tagline" value={form.site_tagline} maxLength={190} readOnly />
            <input
                name="company_legal_name"
                value={form.company_legal_name}
                maxLength={190}
                readOnly
            />
            <input
                name="business_registration_number"
                value={form.business_registration_number}
                maxLength={100}
                readOnly
            />
            <input name="tax_id" value={form.tax_id} maxLength={100} readOnly />
            <input name="contact_email" type="email" value={form.contact_email} readOnly />
            <input name="support_email" type="email" value={form.support_email} readOnly />
            <input name="sales_email" type="email" value={form.sales_email} readOnly />
            <input name="phone" value={form.phone} maxLength={50} readOnly />
            <input name="whatsapp_number" value={form.whatsapp_number} maxLength={50} readOnly />
            <input
                name="emergency_contact_number"
                value={form.emergency_contact_number}
                maxLength={50}
                readOnly
            />
            <textarea name="office_address" value={form.office_address} maxLength={500} readOnly />
            <HiddenValidationInput
                name="business_timezone"
                value={preferences.businessTimezone}
                required
                error="Business timezone is required"
            />
            <HiddenValidationInput name="currency" value={preferences.currency} />
            <HiddenValidationInput name="default_country" value={preferences.defaultCountry} />
            <HiddenValidationInput name="default_language" value={preferences.defaultLanguage} />
            <HiddenValidationInput
                name="date_format"
                value={preferences.dateFormat}
                required
                error="Date format is required"
            />
            <HiddenValidationInput
                name="time_format"
                value={preferences.timeFormat}
                required
                error="Time format is required"
            />
        </div>
    );
}

function HiddenValidationInput({ name, value, required = false, error = "" }) {
    return (
        <input
            name={name}
            value={value || ""}
            required={required}
            data-error={error || undefined}
            readOnly
        />
    );
}

function preferenceFieldName(key) {
    return (
        {
            businessTimezone: "business_timezone",
            defaultCountry: "default_country",
            defaultLanguage: "default_language",
            dateFormat: "date_format",
            timeFormat: "time_format",
        }[key] || key
    );
}

function formatPreviewDateTime(dateFormat, timeFormat, timezone) {
    return formatDateTime(new Date("2026-05-22T10:30:00+06:00"), null, "datetime", {
        dateFormat,
        timeFormat,
        timezone,
    });
}
