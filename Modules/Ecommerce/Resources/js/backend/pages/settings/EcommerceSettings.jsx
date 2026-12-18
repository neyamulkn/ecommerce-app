import { CreditCard, Save, Settings2, ShoppingCart, UserRoundCheck } from "lucide-react";
import { useEffect, useState } from "react";

import useCan from "@backend/hooks/useCan";
import { usePaymentMethods } from "@backend/components/input/payment/usePaymentMethods";
import { toastNotify } from "@backend/utils/toast";

import { ecommerceSettingsService } from "../../services/ecommerceSettingsService";

export { default } from "./EcommerceSettingsTabs";

export function LegacyEcommerceSettings() {
    const canEdit = useCan()("ecommerce-settings-edit");
    const [settings, setSettings] = useState(null);
    const [saving, setSaving] = useState(false);
    const { methods: paymentOptions, loading: paymentMethodsLoading } =
        usePaymentMethods("receive");

    useEffect(() => {
        ecommerceSettingsService.show().then(({ data }) => setSettings(data.data.settings));
    }, []);

    const updateCheckout = (key, value) =>
        setSettings((current) => ({
            ...current,
            checkout: { ...current.checkout, [key]: value },
        }));

    const togglePayment = (method) => {
        const active = settings.checkout.payment_methods;
        updateCheckout(
            "payment_methods",
            active.includes(method) ? active.filter((item) => item !== method) : [...active, method]
        );
    };

    const save = async () => {
        if (!settings.checkout.payment_methods.length)
            return toastNotify.error("Select at least one payment method.");
        setSaving(true);
        try {
            const { data } = await ecommerceSettingsService.update(settings);
            setSettings(data.data.settings);
            toastNotify.success(data.message || "Checkout settings saved.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to save settings.");
        } finally {
            setSaving(false);
        }
    };

    if (!settings)
        return (
            <div className="animate-pulse space-y-5 p-6">
                <div className="h-24 rounded-2xl bg-slate-100" />
                <div className="h-80 rounded-2xl bg-slate-100" />
            </div>
        );

    return (
        <div className="space-y-5 bg-slate-50/70 p-4 md:p-6">
            <header className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                    <span className="grid size-11 place-items-center rounded-xl bg-blue-50 text-blue-600">
                        <Settings2 size={22} />
                    </span>
                    <div>
                        <h1 className="text-2xl font-semibold text-slate-950">Checkout settings</h1>
                        <p className="mt-1 text-sm text-slate-500">
                            Choose how customers keep carts and complete orders.
                        </p>
                    </div>
                </div>
                {canEdit && (
                    <button
                        type="button"
                        disabled={saving}
                        onClick={save}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                        <Save size={17} />
                        {saving ? "Saving..." : "Save settings"}
                    </button>
                )}
            </header>
            <div className="grid gap-5 xl:grid-cols-2">
                <SettingCard
                    icon={UserRoundCheck}
                    title="Customer checkout"
                    description="Control who can place an order and what happens during checkout."
                >
                    <Toggle
                        checked={settings.checkout.allow_guest_checkout}
                        onChange={(value) => updateCheckout("allow_guest_checkout", value)}
                        title="Allow guest checkout"
                        note="Customers can order without creating an account."
                        disabled={!canEdit}
                    />
                    <Toggle
                        checked={settings.checkout.allow_login_during_checkout}
                        onChange={(value) => updateCheckout("allow_login_during_checkout", value)}
                        title="Allow login during checkout"
                        note="A guest can sign in and keep the current cart."
                        disabled={!canEdit}
                    />
                    <Toggle
                        checked={settings.checkout.allow_account_creation}
                        onChange={(value) => updateCheckout("allow_account_creation", value)}
                        title="Allow account creation"
                        note="Customers may create an account from checkout when this option is added to the storefront."
                        disabled={!canEdit}
                    />
                </SettingCard>
                <SettingCard
                    icon={CreditCard}
                    title="Payment methods"
                    description="Only enabled methods appear to customers."
                >
                    {paymentMethodsLoading ? (
                        <p className="text-sm text-slate-500">Loading payment methods...</p>
                    ) : (
                        paymentOptions
                            .filter((option) => ["cash", "bank"].includes(option.type))
                            .map((option) => (
                                <label
                                    key={option.value}
                                    className="flex cursor-pointer gap-3 rounded-xl border border-slate-200 p-4"
                                >
                                    <input
                                        type="checkbox"
                                        disabled={!canEdit}
                                        checked={settings.checkout.payment_methods.includes(
                                            option.value
                                        )}
                                        onChange={() => togglePayment(option.value)}
                                        className="mt-1 size-4 rounded text-blue-600"
                                    />
                                    <span>
                                        <strong className="block text-sm">
                                            {option.type === "cash"
                                                ? "Cash on delivery"
                                                : option.label}
                                        </strong>
                                        <span className="mt-1 block text-xs leading-5 text-slate-500">
                                            {option.description ||
                                                "Available for customer payments."}
                                        </span>
                                    </span>
                                </label>
                            ))
                    )}
                </SettingCard>
                <SettingCard
                    icon={ShoppingCart}
                    title="Cart & checkout lifetime"
                    description="Keep abandoned carts useful without retaining temporary sessions forever."
                    className="xl:col-span-2"
                >
                    <div className="grid gap-4 sm:grid-cols-2">
                        <NumberField
                            label="Guest cart expires after"
                            suffix="days"
                            value={settings.checkout.guest_cart_expiry_days}
                            min={1}
                            max={365}
                            disabled={!canEdit}
                            onChange={(value) => updateCheckout("guest_cart_expiry_days", value)}
                        />
                        <NumberField
                            label="Checkout session expires after"
                            suffix="minutes"
                            value={settings.checkout.checkout_session_minutes}
                            min={10}
                            max={1440}
                            disabled={!canEdit}
                            onChange={(value) => updateCheckout("checkout_session_minutes", value)}
                        />
                    </div>
                </SettingCard>
            </div>
        </div>
    );
}

function SettingCard({ icon: Icon, title, description, className = "", children }) {
    return (
        <section
            className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-sm ${className}`}
        >
            <div className="flex gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-700">
                    <Icon size={20} />
                </span>
                <div>
                    <h2 className="font-semibold text-slate-950">{title}</h2>
                    <p className="mt-1 text-sm text-slate-500">{description}</p>
                </div>
            </div>
            <div className="mt-5 space-y-3">{children}</div>
        </section>
    );
}

function Toggle({ checked, onChange, title, note, disabled }) {
    return (
        <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-slate-200 p-4">
            <span>
                <strong className="block text-sm">{title}</strong>
                <span className="mt-1 block text-xs leading-5 text-slate-500">{note}</span>
            </span>
            <input
                type="checkbox"
                checked={checked}
                disabled={disabled}
                onChange={(event) => onChange(event.target.checked)}
                className="mt-1 size-5 rounded text-blue-600"
            />
        </label>
    );
}

function NumberField({ label, suffix, value, min, max, disabled, onChange }) {
    return (
        <label>
            <span className="text-sm font-medium text-slate-700">{label}</span>
            <div className="mt-2 flex overflow-hidden rounded-xl border border-slate-200 focus-within:border-blue-500">
                <input
                    type="number"
                    min={min}
                    max={max}
                    disabled={disabled}
                    value={value}
                    onChange={(event) => onChange(Number(event.target.value))}
                    className="min-w-0 flex-1 px-4 py-3 outline-none"
                />
                <span className="grid place-items-center bg-slate-50 px-4 text-sm text-slate-500">
                    {suffix}
                </span>
            </div>
        </label>
    );
}
