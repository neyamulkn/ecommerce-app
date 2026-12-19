import { Banknote, HandCoins, MapPin, ShieldCheck } from "lucide-react";

import { NumberField, OptionalAmountField, SettingCard, Toggle } from "./EcommerceSettingControls";

const inputClass =
    "mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-500 disabled:bg-slate-50";

const feeTypes = [
    ["none", "No charge"],
    ["fixed", "Fixed amount"],
    ["percent", "Percentage of the order"],
];
const advanceTypes = [
    ["none", "Nothing, everything is paid at the door"],
    ["shipping", "The delivery charge"],
    ["percent", "A percentage of the order"],
];

/** Who may pay on delivery, what it costs and what is paid in advance. */
export default function CashOnDeliverySettings({ settings, canEdit, updateSection }) {
    const cod = settings.cod;
    const set = (key) => (value) => updateSection("cod", key, value);
    const locked = !canEdit || !cod.enabled;
    const amount = (key, label, note, placeholder) => (
        <OptionalAmountField
            label={label}
            note={note}
            placeholder={placeholder}
            value={cod[key]}
            disabled={locked}
            onChange={set(key)}
        />
    );
    const percent = (key, label) => (
        <NumberField
            label={label}
            suffix="%"
            value={cod[key] ?? 0}
            min={0}
            max={100}
            step="0.01"
            disabled={locked}
            onChange={set(key)}
        />
    );

    return (
        <div className="grid gap-5 xl:grid-cols-2">
            <SettingCard
                icon={Banknote}
                title="Offer and charge"
                description="Couriers often keep about 1% of the cash they collect. Charge it to the customer or leave it out."
            >
                <Toggle
                    checked={cod.enabled}
                    onChange={set("enabled")}
                    title="Offer cash on delivery"
                    note="Also keep the Cash method on for checkout in Payment Methods."
                    disabled={!canEdit}
                />
                <Choice
                    label="Cash on delivery charge"
                    value={cod.fee_type}
                    options={feeTypes}
                    disabled={locked}
                    onChange={set("fee_type")}
                />
                {cod.fee_type === "percent" ? percent("fee_value", "Charge") : null}
                {cod.fee_type === "fixed"
                    ? amount("fee_value", "Charge", "Added once per order.", "0")
                    : null}
                {cod.fee_type !== "none"
                    ? amount(
                          "fee_free_from",
                          "No charge from",
                          "Orders at or above this amount pay no cash on delivery charge.",
                          "Always charge"
                      )
                    : null}
            </SettingCard>

            <SettingCard
                icon={ShieldCheck}
                title="Limits"
                description="A refused parcel costs you both ways, so keep the risk small. Leave a field empty for no limit."
            >
                <div className="grid gap-3 sm:grid-cols-2">
                    {amount("minimum_order", "Smallest order", "Including delivery.")}
                    {amount("maximum_order", "Largest order", "Larger orders are paid in advance.")}
                </div>
                {amount(
                    "new_customer_maximum",
                    "Largest order for new customers",
                    "Applies to guests and customers without a delivered order."
                )}
                <Toggle
                    checked={cod.allow_guests}
                    onChange={set("allow_guests")}
                    title="Allow guests"
                    note="Turn off to ask customers to sign in before they pay on delivery."
                    disabled={locked}
                />
                <label className={locked ? "block opacity-60" : "block"}>
                    <span className="text-sm font-medium text-slate-700">
                        Stop after cancelled orders
                    </span>
                    <input
                        type="number"
                        min="1"
                        max="100"
                        disabled={locked}
                        placeholder="Never"
                        value={cod.block_after_cancellations ?? ""}
                        onChange={(event) =>
                            set("block_after_cancellations")(
                                event.target.value === "" ? null : Number(event.target.value)
                            )
                        }
                        className={`${inputClass} h-12`}
                    />
                    <span className="mt-1 block text-xs leading-5 text-slate-500">
                        Customers (or guests with the same phone number) with this many cancelled cash on
                        delivery orders must pay in advance, unless they received more than they cancelled.
                    </span>
                </label>
            </SettingCard>

            <SettingCard
                icon={HandCoins}
                title="Advance payment"
                description="Ask for a small part first, so only serious orders are shipped."
            >
                <Choice
                    label="Paid in advance"
                    value={cod.advance_type}
                    options={advanceTypes}
                    disabled={locked}
                    onChange={set("advance_type")}
                />
                {cod.advance_type === "percent" ? percent("advance_value", "Advance") : null}
                {cod.advance_type !== "none" ? (
                    <>
                        {amount(
                            "advance_from",
                            "Only for orders from",
                            "Smaller orders need no advance.",
                            "All orders"
                        )}
                        <label className={locked ? "block opacity-60" : "block"}>
                            <span className="text-sm font-medium text-slate-700">
                                How to pay the advance
                            </span>
                            <textarea
                                rows={4}
                                maxLength={2000}
                                disabled={locked}
                                value={cod.advance_instructions || ""}
                                onChange={(event) => set("advance_instructions")(event.target.value)}
                                placeholder="e.g. Send the advance to bKash 01XXXXXXXXX and enter the transaction number."
                                className={`${inputClass} py-3`}
                            />
                            <span className="mt-1 block text-xs leading-5 text-slate-500">
                                Customers enter the transaction number at checkout. Check it, then record
                                the payment on the order. Not needed when an online payment gateway is
                                connected: the advance is then paid and confirmed online.
                            </span>
                        </label>
                    </>
                ) : null}
            </SettingCard>

            <SettingCard
                icon={MapPin}
                title="Areas, products and sellers"
                description="Cash on delivery can also be switched off only where you do not want it."
            >
                <ul className="space-y-2 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm leading-6 text-blue-900">
                    <li>
                        <strong>An area:</strong> Shipping → edit the zone.
                    </li>
                    <li>
                        <strong>A product:</strong> edit the product → Shipping.
                    </li>
                    <li>
                        <strong>A seller:</strong> Sellers → edit the seller. Marketplace settings decide if
                        sellers may change it themselves.
                    </li>
                </ul>
                <p className="text-xs leading-5 text-slate-500">
                    One product without cash on delivery is enough for the whole order to need advance
                    payment. The customer sees the reason at checkout.
                </p>
            </SettingCard>
        </div>
    );
}

function Choice({ label, value, options, disabled, onChange }) {
    return (
        <label className={disabled ? "block opacity-60" : "block"}>
            <span className="text-sm font-medium text-slate-700">{label}</span>
            <select
                value={value}
                disabled={disabled}
                onChange={(event) => onChange(event.target.value)}
                className={`${inputClass} h-12`}
            >
                {options.map(([key, text]) => (
                    <option key={key} value={key}>
                        {text}
                    </option>
                ))}
            </select>
        </label>
    );
}
