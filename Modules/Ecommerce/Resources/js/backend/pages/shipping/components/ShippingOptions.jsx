import { Save, Scale } from "lucide-react";
import { useEffect, useState } from "react";

import { OptionalAmountField, SettingCard } from "../../settings/components/EcommerceSettingControls";

const selectClass =
    "mt-2 h-12 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-500 disabled:bg-slate-50 disabled:opacity-60";
const divisors = [5000, 6000, 4000];

/** How size, shipping class and fixed charges count, for every zone. */
export default function ShippingOptions({ options, canEdit, onSave }) {
    const [form, setForm] = useState(options);
    const [saving, setSaving] = useState(false);
    useEffect(() => setForm(options), [options]);

    const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));
    const save = async () => {
        setSaving(true);
        await onSave({
            ...form,
            class_charges: Object.fromEntries(
                Object.entries(form.class_charges).map(([name, charge]) => [name, charge ?? 0])
            ),
        });
        setSaving(false);
    };

    return (
        <SettingCard
            icon={Scale}
            title="Weight, size and extra charges"
            description="These rules apply in every zone."
        >
            <div className="grid gap-4 md:grid-cols-2">
                <label className="block text-sm font-medium text-slate-700">
                    Large but light parcels
                    <select
                        className={selectClass}
                        disabled={!canEdit}
                        value={form.volumetric_divisor}
                        onChange={(event) => set("volumetric_divisor", Number(event.target.value))}
                    >
                        {[...new Set([...divisors, form.volumetric_divisor])]
                            .filter(Boolean)
                            .map((divisor) => (
                                <option key={divisor} value={divisor}>
                                    Charge by size when it is higher (÷ {divisor})
                                </option>
                            ))}
                        <option value={0}>Use the real weight only</option>
                    </select>
                    <span className="mt-1 block text-xs font-normal leading-5 text-slate-500">
                        Length × width × height in cm, divided by this number, counts as kg. Use the
                        number your courier uses.
                    </span>
                </label>
                <label className="block text-sm font-medium text-slate-700">
                    Products with a fixed charge
                    <select
                        className={selectClass}
                        disabled={!canEdit}
                        value={form.fixed_charge_per}
                        onChange={(event) => set("fixed_charge_per", event.target.value)}
                    >
                        <option value="product">Charge once, whatever the quantity</option>
                        <option value="unit">Charge for every unit</option>
                    </select>
                    <span className="mt-1 block text-xs font-normal leading-5 text-slate-500">
                        For sofas, fridges and other products that have their own delivery charge.
                    </span>
                </label>
                {Object.entries(form.class_charges).map(([name, charge]) => (
                    <OptionalAmountField
                        key={name}
                        label={`${name}: extra per unit`}
                        disabled={!canEdit}
                        value={Number(charge) ? charge : null}
                        placeholder="No extra charge"
                        note="Added to the zone charge of products in this shipping class."
                        onChange={(value) =>
                            set("class_charges", { ...form.class_charges, [name]: value })
                        }
                    />
                ))}
                <OptionalAmountField
                    label="Free delivery for the whole order from"
                    disabled={!canEdit}
                    value={form.free_shipping_minimum}
                    placeholder="Off"
                    note="Waives every delivery charge in the order, in all zones. For one zone only, set it on the zone."
                    onChange={(value) => set("free_shipping_minimum", value)}
                />
            </div>
            {canEdit ? (
                <div className="flex justify-end pt-2">
                    <button
                        type="button"
                        disabled={saving}
                        onClick={save}
                        className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                        <Save size={16} /> {saving ? "Saving..." : "Save options"}
                    </button>
                </div>
            ) : null}
        </SettingCard>
    );
}
