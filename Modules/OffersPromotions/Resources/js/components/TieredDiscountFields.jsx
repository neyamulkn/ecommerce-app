import { Plus, Trash2 } from "lucide-react";

import CommonInput from "@backend/components/input/CommonInput";
import InputSelect from "@backend/components/input/InputSelect";
import { Button } from "@backend/components/ui/button";

const defaultTier = (minimumQuantity = "") => ({
    minimum_quantity: minimumQuantity,
    value: "",
});

export default function TieredDiscountFields({
    discountType,
    tiers,
    errors = {},
    onTypeChange,
    onChange,
}) {
    const rows = Array.isArray(tiers) && tiers.length ? tiers : [defaultTier(2), defaultTier(5)];
    const update = (index, key, value) =>
        onChange(
            rows.map((tier, position) =>
                position === index ? { ...tier, [key]: value } : tier
            )
        );

    return (
        <div className="mt-5 rounded-xl bg-slate-50 p-4 sm:p-5">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                <div>
                    <h3 className="font-semibold text-slate-900">Quantity tiers</h3>
                    <p className="mt-1 text-xs leading-5 text-slate-500">
                        The highest qualifying tier is applied to all matching items.
                    </p>
                </div>
                <div className="w-full sm:w-52">
                    <InputSelect
                        label="Discount type"
                        required
                        value={discountType}
                        options={[
                            { value: "percentage", label: "Percentage" },
                            { value: "fixed", label: "Fixed amount" },
                        ]}
                        onChange={onTypeChange}
                    />
                </div>
            </div>

            <div className="mt-4 space-y-3">
                {rows.map((tier, index) => (
                    <div key={index} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
                        <CommonInput
                            type="number"
                            label="Buy at least"
                            required
                            min={2}
                            value={tier.minimum_quantity ?? ""}
                            error={Boolean(
                                errors[`settings.tiers.${index}.minimum_quantity`]?.[0]
                            )}
                            errorMessage={
                                errors[`settings.tiers.${index}.minimum_quantity`]?.[0]
                            }
                            onChange={(event) =>
                                update(index, "minimum_quantity", event.target.value)
                            }
                        />
                        <CommonInput
                            type="number"
                            label={
                                discountType === "percentage"
                                    ? "Discount (%)"
                                    : "Discount amount"
                            }
                            required
                            min={0.01}
                            max={discountType === "percentage" ? 100 : undefined}
                            value={tier.value ?? ""}
                            error={Boolean(errors[`settings.tiers.${index}.value`]?.[0])}
                            errorMessage={errors[`settings.tiers.${index}.value`]?.[0]}
                            onChange={(event) => update(index, "value", event.target.value)}
                        />
                        <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            title="Remove tier"
                            disabled={rows.length <= 2}
                            onClick={() =>
                                onChange(rows.filter((_, position) => position !== index))
                            }
                        >
                            <Trash2 className="size-4" />
                        </Button>
                    </div>
                ))}
            </div>

            {errors["settings.tiers"]?.[0] ? (
                <p className="mt-3 text-sm text-red-600">{errors["settings.tiers"][0]}</p>
            ) : null}

            <Button
                type="button"
                variant="outline"
                className="mt-4"
                disabled={rows.length >= 10}
                onClick={() => onChange([...rows, defaultTier()])}
            >
                <Plus className="size-4" /> Add tier
            </Button>
        </div>
    );
}
