import { Banknote, LayoutGrid, Save, RotateCcw, Settings2, ShieldCheck, ShoppingCart } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import useCan from "@backend/hooks/useCan";
import { toastNotify } from "@backend/utils/toast";

import { ecommerceSettingsService } from "../../services/ecommerceSettingsService";
import { NumberField, SettingCard, Toggle } from "./components/EcommerceSettingControls";
import CashOnDeliverySettings from "./components/CashOnDeliverySettings";
import OrderWorkflowSettings from "./components/OrderWorkflowSettings";
import ProductCardSettings from "./components/ProductCardSettings";

const tabs = [
    {
        id: "orders",
        label: "Orders & checkout",
        description: "Checkout, approval and payment flow.",
        icon: ShoppingCart,
    },
    {
        id: "cod",
        label: "Cash on delivery",
        description: "Charge, limits and advance payment.",
        icon: Banknote,
    },
    {
        id: "returns",
        label: "Cancellations & returns",
        description: "Simple self-service rules and return window.",
        icon: RotateCcw,
    },
    {
        id: "product_card",
        label: "Product card",
        description: "What product cards show in the shop and how they look.",
        icon: LayoutGrid,
    },
];

export default function EcommerceSettingsTabs() {
    const canEdit = useCan()("ecommerce-settings-edit");
    const [activeTab, setActiveTab] = useState("orders");
    const [settings, setSettings] = useState(null);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        ecommerceSettingsService.show().then(({ data }) => {
            setSettings(data.data.settings);
        });
    }, []);

    const activeTabDetails = useMemo(
        () => tabs.find((tab) => tab.id === activeTab) || tabs[0],
        [activeTab]
    );

    const updateSection = (section, key, value) => {
        setSettings((current) => ({
            ...current,
            [section]: { ...current[section], [key]: value },
        }));
    };

    const save = async () => {
        setSaving(true);
        try {
            const { data } = await ecommerceSettingsService.update(settings);
            setSettings(data.data.settings);
            toastNotify.success(data.message || "Ecommerce settings saved.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to save settings.");
        } finally {
            setSaving(false);
        }
    };

    if (!settings) {
        return <SettingsSkeleton />;
    }

    const ActiveIcon = activeTabDetails.icon;
    return (
        <div className="space-y-5 bg-slate-50/70 p-4 md:p-6">
            <header className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                    <span className="grid size-11 place-items-center rounded-xl bg-blue-50 text-blue-600">
                        <Settings2 size={22} />
                    </span>
                    <div>
                        <h1 className="text-2xl font-semibold text-slate-950">
                            Ecommerce settings
                        </h1>
                        <p className="mt-1 text-sm text-slate-500">
                            Configure the order lifecycle, returns, customer updates and product cards.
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

            <div className="grid grid-cols-1 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:grid-cols-[260px_minmax(0,1fr)]">
                <nav className="min-w-0 border-b border-slate-200 p-3 lg:border-b-0 lg:border-r">
                    <div className="flex gap-2 overflow-x-auto lg:flex-col">
                        {tabs.map((tab) => (
                            <TabButton
                                key={tab.id}
                                tab={tab}
                                selected={activeTab === tab.id}
                                onClick={() => setActiveTab(tab.id)}
                            />
                        ))}
                    </div>
                </nav>

                <main className="min-w-0">
                    <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-4">
                        <span className="grid size-10 place-items-center rounded-xl bg-slate-100 text-slate-700">
                            <ActiveIcon size={20} />
                        </span>
                        <div>
                            <h2 className="font-semibold text-slate-950">
                                {activeTabDetails.label}
                            </h2>
                            <p className="text-sm text-slate-500">
                                {activeTabDetails.description}
                            </p>
                        </div>
                    </div>

                    <div className="p-4 md:p-6">
                        {activeTab === "orders" && (
                            <OrderWorkflowSettings
                                settings={settings}
                                canEdit={canEdit}
                                updateSection={updateSection}
                            />
                        )}
                        {activeTab === "product_card" && (
                            <ProductCardSettings
                                settings={settings}
                                canEdit={canEdit}
                                updateSection={updateSection}
                            />
                        )}
                        {activeTab === "cod" && (
                            <CashOnDeliverySettings
                                settings={settings}
                                canEdit={canEdit}
                                updateSection={updateSection}
                            />
                        )}
                        {activeTab === "returns" && (
                            <ReturnsSettings
                                settings={settings}
                                canEdit={canEdit}
                                updateSection={updateSection}
                            />
                        )}
                    </div>
                </main>
            </div>
        </div>
    );
}

function ReturnsSettings({ settings, canEdit, updateSection }) {
    return (
        <div className="grid gap-5 xl:grid-cols-2">
            <SettingCard
                icon={ShieldCheck}
                title="Customer cancellations"
                description="Safe orders are cancelled automatically without admin work."
            >
                <Toggle
                    checked={settings.cancellations.customer_requests_enabled}
                    onChange={(value) =>
                        updateSection("cancellations", "customer_requests_enabled", value)
                    }
                    title="Allow online order cancellation"
                    note="Only unpaid orders with no fulfillment activity can be cancelled. Paid or prepared orders are sent to store support."
                    disabled={!canEdit}
                />
                <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm leading-6 text-emerald-900">
                    Stock release, order status, timeline and customer notification are handled automatically.
                </p>
            </SettingCard>

            <SettingCard
                icon={RotateCcw}
                title="Customer return requests"
                description="Admins can always create returns. This controls customer self-service."
            >
                <Toggle
                    checked={settings.returns.customer_requests_enabled}
                    onChange={(value) =>
                        updateSection("returns", "customer_requests_enabled", value)
                    }
                    title="Allow customers to request returns"
                    note="Eligible delivered items can be selected from the customer order page."
                    disabled={!canEdit}
                />
                <NumberField
                    label="Return window"
                    suffix="days after delivery"
                    value={settings.returns.return_window_days}
                    min={1}
                    max={365}
                    disabled={!canEdit || !settings.returns.customer_requests_enabled}
                    onChange={(value) => updateSection("returns", "return_window_days", value)}
                />
            </SettingCard>

            <SettingCard
                icon={ShieldCheck}
                title="Customer instructions"
                description="Shown before a customer submits a return request."
            >
                <label className={canEdit ? "block" : "block opacity-60"}>
                    <span className="text-sm font-medium text-slate-700">Return preparation</span>
                    <textarea
                        rows={6}
                        disabled={!canEdit}
                        value={settings.returns.instructions || ""}
                        onChange={(event) =>
                            updateSection("returns", "instructions", event.target.value)
                        }
                        placeholder="Tell customers how to prepare and send returned products."
                        className="mt-2 w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-blue-500 disabled:bg-slate-50"
                    />
                </label>
            </SettingCard>
        </div>
    );
}

function TabButton({ tab, selected, onClick }) {
    const Icon = tab.icon;

    return (
        <button
            type="button"
            onClick={onClick}
            className={`flex min-w-52 items-start gap-3 rounded-xl p-3 text-left transition lg:min-w-0 ${
                selected ? "bg-blue-50 text-blue-700" : "text-slate-700 hover:bg-slate-50"
            }`}
        >
            <span
                className={`mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg ${
                    selected ? "bg-white text-blue-600" : "bg-slate-100"
                }`}
            >
                <Icon size={18} />
            </span>
            <span>
                <strong className="block text-sm">{tab.label}</strong>
                <span className="mt-1 block text-xs leading-5 text-slate-500">
                    {tab.description}
                </span>
            </span>
        </button>
    );
}

function SettingsSkeleton() {
    return (
        <div className="animate-pulse space-y-5 p-6">
            <div className="h-24 rounded-2xl bg-slate-100" />
            <div className="h-80 rounded-2xl bg-slate-100" />
        </div>
    );
}
