import { useEffect, useState } from "react";
import { Clock3 } from "lucide-react";

import TimezoneSelect from "@backend/components/input/TimezoneSelect";
import { timezoneOptions } from "@backend/utils/adminDateTimeFormat";

import { sellerApi } from "./sellerApi";
import SellerCashOnDelivery from "./SellerCashOnDelivery";
import SellerDeliveryRates from "./SellerDeliveryRates";
import { useSellerAuth } from "./SellerAuthContext";
import useSellerCan from "./useSellerCan";

const messageFrom = (error) =>
    Object.values(error.response?.data?.errors || {}).flat()[0]
    || error.response?.data?.message
    || "Could not save your timezone.";

export default function SellerSettings({ onUpdated }) {
    const { seller } = useSellerAuth();
    const can = useSellerCan();
    const [timezone, setTimezone] = useState(seller?.user?.timezone || "");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");

    useEffect(() => {
        setTimezone(seller?.user?.timezone || "");
    }, [seller?.user?.timezone]);

    const submit = async (event) => {
        event.preventDefault();
        setSaving(true);
        setError("");
        setMessage("");

        try {
            const response = await sellerApi.updateProfile({ timezone: timezone || null });
            onUpdated(response.data.data);
            setMessage(response.data.message || "Preferences updated.");
        } catch (requestError) {
            setError(messageFrom(requestError));
        } finally {
            setSaving(false);
        }
    };

    const editable = can("seller-settings-manage");

    return (
        <div className="mx-auto max-w-3xl space-y-5">
            <div>
                <h1 className="text-2xl font-bold text-slate-950">Settings</h1>
                <p className="mt-1 text-sm text-slate-500">
                    Manage your timezone, cash on delivery and delivery charges.
                </p>
            </div>

            <form onSubmit={submit} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <div className="flex items-start gap-3 border-b border-slate-100 pb-5">
                    <span className="rounded-xl bg-blue-50 p-2.5 text-blue-700">
                        <Clock3 size={20} />
                    </span>
                    <div>
                        <h2 className="font-semibold text-slate-900">Date and time</h2>
                        <p className="mt-1 text-sm text-slate-500">
                            Order, return and payout dates use this timezone.
                        </p>
                    </div>
                </div>

                <div className="mt-5 max-w-xl">
                    <TimezoneSelect
                        label="Timezone"
                        placeholder="Use business timezone"
                        value={timezone}
                        onChange={setTimezone}
                        options={timezoneOptions}
                        isCloseable
                    />
                    <p className="mt-2 text-xs text-slate-500">
                        Leave empty to use the business timezone.
                    </p>
                </div>

                {error ? <p className="mt-4 text-sm text-red-600">{error}</p> : null}
                {message ? <p className="mt-4 text-sm text-emerald-700">{message}</p> : null}

                {editable ? (
                    <div className="mt-6 flex justify-end border-t border-slate-100 pt-5">
                        <button
                            type="submit"
                            disabled={saving}
                            className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            {saving ? "Saving..." : "Save preferences"}
                        </button>
                    </div>
                ) : null}
            </form>

            {seller ? <SellerCashOnDelivery seller={seller} editable={editable} onUpdated={onUpdated} /> : null}
            <SellerDeliveryRates />
        </div>
    );
}
