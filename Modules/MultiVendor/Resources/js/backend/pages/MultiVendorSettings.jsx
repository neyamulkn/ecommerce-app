import { useEffect, useState } from "react";

import PageTitle from "@backend/components/PageTitle";
import { Button } from "@backend/components/ui/button";
import { ToggleButton } from "@backend/components/input/toggle";
import InputSelect from "@backend/components/input/InputSelect";
import useCan from "@backend/hooks/useCan";
import { toastNotify } from "@backend/utils/toast";

import { sellerService } from "../services/sellerService";

const fields = [
    {
        key: "registration_enabled",
        label: "Allow seller registration",
        hint: "Let new sellers request an account from the seller portal.",
    },
    {
        key: "require_email_verification",
        label: "Require email verification",
        hint: "Sellers must confirm their email before signing in.",
    },
    {
        key: "require_admin_approval",
        label: "Require admin approval",
        hint: "New shops stay pending until an admin activates them.",
    },
];

export default function MultiVendorSettings() {
    const can = useCan();
    const [settings, setSettings] = useState(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        sellerService
            .portalSettings()
            .then(({ data }) => setSettings(data.data))
            .catch(() => setError("Could not load seller portal settings."))
            .finally(() => setLoading(false));
    }, []);

    const save = async () => {
        setSaving(true);
        try {
            const { data } = await sellerService.updatePortalSettings(settings);
            setSettings(data.data);
            toastNotify.success("Seller portal settings saved.");
        } catch (requestError) {
            toastNotify.error(requestError.response?.data?.message || "Could not save settings.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="mx-auto max-w-3xl space-y-5">
            <PageTitle title="Seller Portal Settings" />
            <div>
                <h1 className="text-2xl font-bold text-slate-900">Marketplace settings</h1>
                <p className="mt-1 text-sm text-slate-500">
                    Control seller access and decide who manages order delivery.
                </p>
            </div>
            {loading ? <p className="text-sm text-slate-500">Loading settings...</p> : null}
            {error ? (
                <p role="alert" className="text-sm text-red-600">
                    {error}
                </p>
            ) : null}
            {settings ? (
                <div className="space-y-5">
                    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                        <h2 className="text-lg font-bold text-slate-900">Order delivery</h2>
                        <p className="mt-1 text-sm text-slate-500">
                            Admins can always manage every shipment. Choose whether sellers can also
                            manage delivery for their own order items.
                        </p>
                        <div className="mt-4">
                            <InputSelect
                                name="fulfillment_mode"
                                label="Who manages seller deliveries?"
                                value={settings.fulfillment_mode || "admin"}
                                disabled={!can("multi-vendor-settings-edit")}
                                options={[
                                    {
                                        value: "admin",
                                        label: "Admin only",
                                    },
                                    {
                                        value: "seller",
                                        label: "Admin and sellers",
                                    },
                                ]}
                                onChange={(value) =>
                                    setSettings((current) => ({
                                        ...current,
                                        fulfillment_mode: value,
                                    }))
                                }
                            />
                            <p className="mt-2 text-xs text-slate-500">
                                {settings.fulfillment_mode === "seller"
                                    ? "Sellers can prepare, ship and complete only their own packages."
                                    : "Sellers can view orders, but delivery controls remain hidden."}
                            </p>
                        </div>
                    </section>

                    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                        <h2 className="text-lg font-bold text-slate-900">Delivery charges</h2>
                        <p className="mt-1 text-sm text-slate-500">
                            How customers pay for delivery when an order has products of several sellers. Zones
                            and store rates are set in Ecommerce → Shipping.
                        </p>
                        <div className="mt-4">
                            <InputSelect
                                name="shipping_charge_mode"
                                label="Delivery charge"
                                value={settings.shipping_charge_mode || "seller"}
                                disabled={!can("multi-vendor-settings-edit")}
                                options={[
                                    { value: "order", label: "One charge per order (store collects and ships everything)" },
                                    { value: "seller", label: "One charge per seller, at the store's rates" },
                                    { value: "seller_rates", label: "One charge per seller, sellers may set their own rates" },
                                ]}
                                onChange={(value) =>
                                    setSettings((current) => ({ ...current, shipping_charge_mode: value }))
                                }
                            />
                        </div>
                        {settings.shipping_charge_mode !== "order" ? (
                            <div className="mt-4 flex items-start justify-between gap-5 rounded-lg bg-slate-50 p-4">
                                <div>
                                    <h3 className="font-semibold text-slate-900">Pay delivery charges to sellers</h3>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Turn on when sellers pay their own courier. What the customer paid for
                                        the parcel is added to the seller&apos;s earnings after delivery, without commission.
                                    </p>
                                </div>
                                <ToggleButton
                                    title="Pay delivery charges to sellers"
                                    isActive={Boolean(settings.pay_shipping_to_sellers)}
                                    disabled={!can("multi-vendor-settings-edit")}
                                    onClick={() =>
                                        setSettings((current) => ({
                                            ...current,
                                            pay_shipping_to_sellers: !current.pay_shipping_to_sellers,
                                        }))
                                    }
                                />
                            </div>
                        ) : null}
                        <div className="mt-4 flex items-start justify-between gap-5 rounded-lg bg-slate-50 p-4">
                            <div>
                                <h3 className="font-semibold text-slate-900">Sellers may refuse cash on delivery</h3>
                                <p className="mt-1 text-sm text-slate-500">
                                    Sellers get a switch in their own settings. You can always change it per
                                    seller; the rules for every order are in Ecommerce settings → Cash on delivery.
                                </p>
                            </div>
                            <ToggleButton
                                title="Sellers may refuse cash on delivery"
                                isActive={Boolean(settings.sellers_choose_cod)}
                                disabled={!can("multi-vendor-settings-edit")}
                                onClick={() =>
                                    setSettings((current) => ({
                                        ...current,
                                        sellers_choose_cod: !current.sellers_choose_cod,
                                    }))
                                }
                            />
                        </div>
                    </section>

                    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                        <h2 className="text-lg font-bold text-slate-900">Returns</h2>
                        <p className="mt-1 text-sm text-slate-500">
                            Admins always control payment refunds. Choose whether sellers can also
                            approve, receive and inspect returns for their own products.
                        </p>
                        <div className="mt-4">
                            <InputSelect
                                name="return_management_mode"
                                label="Who processes seller returns?"
                                value={settings.return_management_mode || "admin"}
                                disabled={!can("multi-vendor-settings-edit")}
                                options={[
                                    { value: "admin", label: "Admin only" },
                                    { value: "seller", label: "Admin and sellers" },
                                ]}
                                onChange={(value) =>
                                    setSettings((current) => ({
                                        ...current,
                                        return_management_mode: value,
                                    }))
                                }
                            />
                            <p className="mt-2 text-xs text-slate-500">
                                {settings.return_management_mode === "seller"
                                    ? "Sellers process their own items; Admin completes the financial refund."
                                    : "Sellers can view their returns, but only Admin can process them."}
                            </p>
                        </div>
                    </section>

                    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                        <h2 className="text-lg font-bold text-slate-900">Commission and payouts</h2>
                        <p className="mt-1 text-sm text-slate-500">
                            Control marketplace commission, earning hold period and minimum seller
                            payout. Rates are managed from Seller Finance.
                        </p>
                        <div className="mt-4 flex items-start justify-between gap-5 rounded-lg bg-slate-50 p-4">
                            <div>
                                <h3 className="font-semibold text-slate-900">
                                    Charge seller commission
                                </h3>
                                <p className="mt-1 text-sm text-slate-500">
                                    Turn this off to keep every saved rule but charge sellers 0
                                    commission.
                                </p>
                            </div>
                            <ToggleButton
                                title="Charge seller commission"
                                isActive={Boolean(settings.commission_enabled)}
                                disabled={!can("multi-vendor-settings-edit")}
                                onClick={() =>
                                    setSettings((current) => ({
                                        ...current,
                                        commission_enabled: !current.commission_enabled,
                                    }))
                                }
                            />
                        </div>
                        <div className="mt-4 grid gap-4 sm:grid-cols-2">
                            <label className="text-sm font-medium text-slate-700">
                                Hold earnings for (days)
                                <input
                                    type="number"
                                    min="0"
                                    max="365"
                                    disabled={!can("multi-vendor-settings-edit")}
                                    value={settings.settlement_hold_days ?? 14}
                                    onChange={(event) =>
                                        setSettings((current) => ({
                                            ...current,
                                            settlement_hold_days: event.target.value,
                                        }))
                                    }
                                    className="mt-1.5 h-11 w-full rounded-lg border border-slate-200 px-3 outline-none focus:border-blue-500"
                                />
                                <span className="mt-1 block text-xs text-slate-500">
                                    Delivered earnings become withdrawable after this return-risk
                                    period.
                                </span>
                            </label>
                            <label className="text-sm font-medium text-slate-700">
                                Minimum payout amount
                                <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    disabled={!can("multi-vendor-settings-edit")}
                                    value={settings.minimum_payout_amount ?? 500}
                                    onChange={(event) =>
                                        setSettings((current) => ({
                                            ...current,
                                            minimum_payout_amount: event.target.value,
                                        }))
                                    }
                                    className="mt-1.5 h-11 w-full rounded-lg border border-slate-200 px-3 outline-none focus:border-blue-500"
                                />
                            </label>
                        </div>
                    </section>

                    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                        <h2 className="mb-5 text-lg font-bold text-slate-900">Seller access</h2>
                        <div className="space-y-5">
                            {fields.map((field) => (
                                <div
                                    key={field.key}
                                    className="flex items-start justify-between gap-5 border-b border-slate-100 pb-5 last:border-0 last:pb-0"
                                >
                                    <div>
                                        <h3 className="font-semibold text-slate-900">
                                            {field.label}
                                        </h3>
                                        <p className="mt-1 text-sm text-slate-500">{field.hint}</p>
                                    </div>
                                    <ToggleButton
                                        title={field.label}
                                        isActive={Boolean(settings[field.key])}
                                        disabled={!can("multi-vendor-settings-edit")}
                                        onClick={() =>
                                            setSettings((current) => ({
                                                ...current,
                                                [field.key]: !current[field.key],
                                            }))
                                        }
                                    />
                                </div>
                            ))}
                        </div>
                    </section>

                    {can("multi-vendor-settings-edit") ? (
                        <div className="flex justify-end">
                            <Button type="button" disabled={saving} onClick={save}>
                                {saving ? "Saving..." : "Save settings"}
                            </Button>
                        </div>
                    ) : null}
                </div>
            ) : null}
        </div>
    );
}
