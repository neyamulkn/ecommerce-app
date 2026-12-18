import {
    BadgePercent,
    ClipboardCheck,
    Copy,
    Info,
    Loader2,
    PackageCheck,
    ShieldCheck,
} from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@backend/components/ui/button";
import { toastNotify } from "@backend/utils/toast";

import { b2bWholesaleService } from "../services/b2bWholesaleService";

const defaults = {
    pricing: {
        product_specific_enabled: true,
        bulk_rules_enabled: true,
        allow_public_pricing: true,
        allow_customer_specific_pricing: true,
        allow_purchase_restrictions: true,
        default_audience: "approved_b2b",
        default_minimum_quantity: 10,
    },
    applications: {
        enabled: true,
        require_documents: false,
        allow_reapplication: true,
    },
};

export default function B2BWholesaleSettingsPage() {
    const [settings, setSettings] = useState(defaults);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        b2bWholesaleService
            .settings()
            .then((response) => setSettings(response.data?.data?.settings || defaults))
            .catch((error) =>
                toastNotify.error(error.response?.data?.message || "Failed to load settings.")
            )
            .finally(() => setLoading(false));
    }, []);

    const update = (section, field, value) =>
        setSettings((current) => ({
            ...current,
            [section]: { ...current[section], [field]: value },
        }));

    const updatePricing = (field, value) => {
        setSettings((current) => {
            const pricing = { ...current.pricing, [field]: value };
            if (
                field === "allow_public_pricing" &&
                !value &&
                pricing.default_audience === "everyone"
            ) {
                pricing.default_audience = "approved_b2b";
            }
            return { ...current, pricing };
        });
    };

    const save = async () => {
        setSaving(true);
        try {
            const response = await b2bWholesaleService.updateSettings(settings);
            setSettings(response.data?.data?.settings || settings);
            toastNotify.success(response.data?.message || "Settings saved.");
        } catch (error) {
            const validation = error.response?.data?.errors;
            const firstError = validation ? Object.values(validation).flat()[0] : null;
            toastNotify.error(
                firstError || error.response?.data?.message || "Failed to save settings."
            );
        } finally {
            setSaving(false);
        }
    };

    const copyLink = async () => {
        await navigator.clipboard.writeText(`${window.location.origin}/wholesale/apply`);
        toastNotify.success("Application link copied.");
    };

    return (
        <div className="space-y-5 p-4 md:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-xl font-semibold text-slate-900 dark:text-white">
                        B2B & Wholesale settings
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Set how wholesale prices, product access and business applications work.
                    </p>
                </div>
                <Button type="button" disabled={loading || saving} onClick={save}>
                    {saving ? "Saving..." : "Save settings"}
                </Button>
            </div>

            {loading ? (
                <div className="rounded-xl border border-slate-200 bg-white p-16 text-center dark:border-slate-700 dark:bg-cDarkView">
                    <Loader2 className="mx-auto size-5 animate-spin text-slate-400" />
                </div>
            ) : (
                <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
                    <div className="space-y-5">
                        <SettingsCard
                            icon={BadgePercent}
                            title="Wholesale pricing"
                            description="Choose which pricing tools admins can use on products."
                        >
                            <Toggle
                                label="Product-specific wholesale prices"
                                note="Shows the B2B & Wholesale section on the Ecommerce product form."
                                checked={settings.pricing.product_specific_enabled}
                                onChange={(checked) =>
                                    updatePricing("product_specific_enabled", checked)
                                }
                            />
                            <Toggle
                                label="Bulk pricing rules"
                                note="Apply quantity discounts to all products or a category. Disabling this also hides its menu."
                                checked={settings.pricing.bulk_rules_enabled}
                                onChange={(checked) => updatePricing("bulk_rules_enabled", checked)}
                            />

                            <div className="grid gap-4 rounded-lg border border-slate-200 p-4 dark:border-slate-700 sm:grid-cols-2">
                                <Field
                                    label="Default price audience"
                                    note="Preselected when an admin enables wholesale pricing on a product."
                                >
                                    <select
                                        className="common-input-text min-h-10 w-full"
                                        value={settings.pricing.default_audience}
                                        disabled={!settings.pricing.product_specific_enabled}
                                        onChange={(event) =>
                                            updatePricing("default_audience", event.target.value)
                                        }
                                    >
                                        <option value="approved_b2b">
                                            All approved B2B customers
                                        </option>
                                        <option value="customer_group">One customer group</option>
                                        {settings.pricing.allow_public_pricing ? (
                                            <option value="everyone">
                                                Everyone (public quantity price)
                                            </option>
                                        ) : null}
                                    </select>
                                </Field>
                                <Field
                                    label="Default minimum quantity"
                                    note="Admins can change this for each product or pricing rule."
                                >
                                    <input
                                        type="number"
                                        min="1"
                                        max="999999"
                                        className="common-input-text min-h-10 w-full"
                                        value={settings.pricing.default_minimum_quantity}
                                        disabled={!settings.pricing.product_specific_enabled}
                                        onChange={(event) =>
                                            updatePricing(
                                                "default_minimum_quantity",
                                                Number(event.target.value || 1)
                                            )
                                        }
                                    />
                                </Field>
                            </div>

                            <div className="grid gap-3 sm:grid-cols-2">
                                <Toggle
                                    compact
                                    label="Public quantity prices"
                                    note="Allow a product price that any customer can receive by buying enough."
                                    checked={settings.pricing.allow_public_pricing}
                                    disabled={!settings.pricing.product_specific_enabled}
                                    onChange={(checked) =>
                                        updatePricing("allow_public_pricing", checked)
                                    }
                                />
                                <Toggle
                                    compact
                                    label="Customer-specific prices"
                                    note="Allow negotiated quantity prices for one B2B customer."
                                    checked={settings.pricing.allow_customer_specific_pricing}
                                    disabled={!settings.pricing.product_specific_enabled}
                                    onChange={(checked) =>
                                        updatePricing("allow_customer_specific_pricing", checked)
                                    }
                                />
                                <Toggle
                                    compact
                                    label="Restricted B2B products"
                                    note="Allow admins to limit a product to its selected B2B audience."
                                    checked={settings.pricing.allow_purchase_restrictions}
                                    disabled={!settings.pricing.product_specific_enabled}
                                    onChange={(checked) =>
                                        updatePricing("allow_purchase_restrictions", checked)
                                    }
                                />
                            </div>
                        </SettingsCard>

                        <SettingsCard
                            icon={ClipboardCheck}
                            title="Wholesale applications"
                            description="Control requests submitted by logged-in customers."
                        >
                            <Toggle
                                label="Accept wholesale applications"
                                note="Enables the customer application page and shows Wholesale Applications in the admin menu."
                                checked={settings.applications.enabled}
                                onChange={(checked) => update("applications", "enabled", checked)}
                            />
                            <div className="grid gap-3 sm:grid-cols-2">
                                <Toggle
                                    compact
                                    label="Require business documents"
                                    note="At least one PDF or image must be attached before submission."
                                    checked={settings.applications.require_documents}
                                    disabled={!settings.applications.enabled}
                                    onChange={(checked) =>
                                        update("applications", "require_documents", checked)
                                    }
                                />
                                <Toggle
                                    compact
                                    label="Allow another application"
                                    note="Rejected customers may correct their details and apply again."
                                    checked={settings.applications.allow_reapplication}
                                    disabled={!settings.applications.enabled}
                                    onChange={(checked) =>
                                        update("applications", "allow_reapplication", checked)
                                    }
                                />
                            </div>
                            {settings.applications.enabled ? (
                                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/50">
                                    <p className="text-xs font-medium text-slate-500">
                                        Customer application link
                                    </p>
                                    <div className="mt-2 flex items-center gap-2">
                                        <code className="min-w-0 flex-1 truncate text-sm">
                                            /wholesale/apply
                                        </code>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="icon"
                                            title="Copy application link"
                                            onClick={copyLink}
                                        >
                                            <Copy size={15} />
                                        </Button>
                                    </div>
                                </div>
                            ) : null}
                        </SettingsCard>
                    </div>

                    <aside className="space-y-4 xl:sticky xl:top-20">
                        <InfoCard
                            icon={ShieldCheck}
                            title="How a price is selected"
                            items={[
                                "A matching product-specific price takes priority.",
                                "Otherwise, the matching bulk rule is used.",
                                "If neither applies, the regular or sale price is used.",
                                "Private prices require an active B2B profile.",
                            ]}
                        />
                        <InfoCard
                            icon={PackageCheck}
                            title="Order management"
                            items={[
                                "Retail and wholesale orders stay in the main Orders list.",
                                "Wholesale orders should be identified with an order type and filter.",
                                "The applied price and rule must be saved with the order as a snapshot.",
                            ]}
                        />
                        <div className="flex gap-2 rounded-xl border border-blue-100 bg-blue-50 p-4 text-xs leading-5 text-blue-800 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-200">
                            <Info className="mt-0.5 size-4 shrink-0" />
                            Settings never delete existing product prices or pricing rules. Disabled
                            features are hidden and stop applying until enabled again.
                        </div>
                    </aside>
                </div>
            )}
        </div>
    );
}

function SettingsCard({ icon: Icon, title, description, children }) {
    return (
        <section className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-cDarkView">
            <div className="flex items-center gap-3 border-b border-slate-200 p-5 dark:border-slate-700">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon size={19} />
                </span>
                <div>
                    <h2 className="font-semibold">{title}</h2>
                    <p className="text-xs text-slate-500">{description}</p>
                </div>
            </div>
            <div className="space-y-4 p-4 sm:p-5">{children}</div>
        </section>
    );
}

function Toggle({ label, note, checked, disabled = false, compact = false, onChange }) {
    return (
        <label
            className={`flex items-start justify-between gap-4 rounded-lg border border-slate-200 ${compact ? "p-3" : "p-4"} dark:border-slate-700 ${disabled ? "opacity-50" : "cursor-pointer"}`}
        >
            <span>
                <span className="block text-sm font-semibold">{label}</span>
                <span className="mt-1 block text-xs leading-5 text-slate-500">{note}</span>
            </span>
            <input
                type="checkbox"
                className="mt-1 size-4 shrink-0 accent-primary"
                checked={checked}
                disabled={disabled}
                onChange={(event) => onChange(event.target.checked)}
            />
        </label>
    );
}

function Field({ label, note, children }) {
    return (
        <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">{label}</span>
            {children}
            <span className="mt-1 block text-xs leading-5 text-slate-500">{note}</span>
        </label>
    );
}

function InfoCard({ icon: Icon, title, items }) {
    return (
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-cDarkView">
            <div className="flex items-center gap-2">
                <Icon size={17} className="text-primary" />
                <h2 className="text-sm font-semibold">{title}</h2>
            </div>
            <ul className="mt-3 space-y-2 text-xs leading-5 text-slate-500">
                {items.map((item) => (
                    <li key={item} className="flex gap-2">
                        <span className="mt-2 size-1 shrink-0 rounded-full bg-slate-400" />
                        <span>{item}</span>
                    </li>
                ))}
            </ul>
        </section>
    );
}
