import { useMemo, useState } from "react";

import MultiSelectDropdown from "@backend/components/input/MultiSelectDropdown";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@backend/components/ui/dialog";
import { getDefaultCurrencyCode } from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";

import { ecommerceShippingService } from "../../../services/ecommerceShippingService";
import { Toggle } from "../../settings/components/EcommerceSettingControls";

const inputClass =
    "mt-1.5 h-11 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-blue-500";

const initialForm = (zone, count) => ({
    name: zone.name || "",
    base_charge: zone.base_charge ?? "",
    included_weight: zone.included_weight ?? 1,
    extra_charge: zone.extra_charge ?? 0,
    free_over: zone.free_over ?? "",
    min_days: zone.min_days ?? "",
    max_days: zone.max_days ?? "",
    cod_allowed: zone.cod_allowed ?? true,
    is_fallback: zone.is_fallback ?? false,
    is_active: zone.is_active ?? true,
    sort_order: zone.sort_order ?? count + 1,
    location_ids: (zone.locations || []).map((location) => String(location.id)),
});

/** "Dhaka City · Dhaka, Bangladesh": areas no other zone has, the ones inside a country first. */
const areaOptions = (areas, zones, zoneId) => {
    const byId = new Map(areas.map((area) => [area.id, area]));
    const taken = new Set(
        zones
            .filter((zone) => zone.id !== zoneId)
            .flatMap((zone) => zone.locations.map((location) => location.id))
    );
    const parentNames = (area) => {
        const names = [];
        let parent = byId.get(area.parent_id);
        while (parent && names.length < 5) {
            names.push(parent.name);
            parent = byId.get(parent.parent_id);
        }
        return names.join(", ");
    };

    return areas
        .filter((area) => !taken.has(area.id))
        .sort(
            (first, second) =>
                Number(first.type === "country") - Number(second.type === "country")
        )
        .map((area) => ({
            value: area.id,
            label:
                area.type === "country"
                    ? `${area.name} (whole country)`
                    : `${area.name} · ${parentNames(area)}`,
        }));
};

export default function ShippingZoneDialog({ zone, zones, areas, onClose, onSaved }) {
    const [form, setForm] = useState(() => initialForm(zone, zones.length));
    const [errors, setErrors] = useState({});
    const [saving, setSaving] = useState(false);
    const options = useMemo(() => areaOptions(areas, zones, zone.id), [areas, zone.id, zones]);
    const currency = getDefaultCurrencyCode();

    const set = (key, value) => {
        setForm((current) => ({ ...current, [key]: value }));
        setErrors((current) => ({ ...current, [key]: undefined }));
    };
    const field = (key, label, props = {}) => (
        <label className="block text-sm font-medium text-slate-700">
            {label}
            <input
                type="number"
                min="0"
                step="0.01"
                value={form[key]}
                onChange={(event) => set(key, event.target.value)}
                className={inputClass}
                {...props}
            />
            <FieldError messages={errors[key]} />
        </label>
    );

    const save = async (event) => {
        event.preventDefault();
        setSaving(true);
        const orNull = (value) => (value === "" ? null : value);
        const payload = {
            ...form,
            free_over: orNull(form.free_over),
            min_days: orNull(form.min_days),
            max_days: orNull(form.max_days),
            location_ids: form.location_ids.map(Number),
        };
        try {
            const { data } = await (zone.id
                ? ecommerceShippingService.updateZone(zone.id, payload)
                : ecommerceShippingService.createZone(payload));
            toastNotify.success(data.message);
            onSaved();
            onClose();
        } catch (error) {
            setErrors(error.response?.data?.errors || {});
            toastNotify.error(error.response?.data?.message || "Could not save the zone.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>{zone.id ? "Edit shipping zone" : "Add shipping zone"}</DialogTitle>
                    <DialogDescription>
                        Where you deliver, what it costs, and how long it takes.
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={save} className="space-y-4">
                    {field("name", "Zone name", {
                        type: "text",
                        step: undefined,
                        min: undefined,
                        required: true,
                        maxLength: 120,
                        placeholder: "e.g. Inside Dhaka",
                    })}
                    <div>
                        <span className="text-sm font-medium text-slate-700">Areas</span>
                        <div className="mt-1.5">
                            <MultiSelectDropdown
                                name="location_ids"
                                value={form.location_ids}
                                options={options}
                                error={errors.location_ids}
                                placeholder="Choose districts, cities or whole countries"
                                searchPlaceholder="Search area..."
                                onChange={(value) => set("location_ids", value)}
                            />
                        </div>
                        <FieldError messages={errors.location_ids} />
                        <span className="mt-1 block text-xs text-slate-500">
                            Areas already in another zone are not listed. More areas can be added in
                            Locations.
                        </span>
                    </div>
                    <Toggle
                        checked={form.is_fallback}
                        onChange={(value) => set("is_fallback", value)}
                        title="Use for everywhere else"
                        note="Covers every place no other zone lists. Only one zone can do this."
                    />
                    <div className="grid gap-4 sm:grid-cols-3">
                        {field("base_charge", `Delivery charge (${currency})`, { required: true })}
                        {field("included_weight", "Covers up to (kg)", { required: true })}
                        {field("extra_charge", `Each extra kg (${currency})`, { required: true })}
                        {field("free_over", `Free delivery from (${currency})`, {
                            placeholder: "Never",
                        })}
                        {field("min_days", "Earliest delivery (days)", {
                            step: 1,
                            placeholder: "—",
                        })}
                        {field("max_days", "Latest delivery (days)", { step: 1, placeholder: "—" })}
                    </div>
                    <Toggle
                        checked={form.cod_allowed}
                        onChange={(value) => set("cod_allowed", value)}
                        title="Cash on delivery"
                        note="Turn it off when couriers do not collect cash here or too many parcels are refused."
                    />
                    <Toggle
                        checked={form.is_active}
                        onChange={(value) => set("is_active", value)}
                        title="Zone is on"
                        note="Turn it off to stop using this zone without deleting it."
                    />
                    <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={saving}
                            className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                        >
                            {saving ? "Saving..." : "Save zone"}
                        </button>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function FieldError({ messages }) {
    return messages ? (
        <span role="alert" className="mt-1 block text-xs text-red-600">
            {messages[0]}
        </span>
    ) : null;
}
