import CommonInput from "@backend/components/input/CommonInput";
import InputSelect from "@backend/components/input/InputSelect";

export default function CashbackFields({ settings, errors = {}, onChange }) {
    const type = settings.cashback_type || "percentage";

    return (
        <div className="mt-5 rounded-xl bg-slate-50 p-4 sm:p-5">
            <h3 className="font-semibold text-slate-900">Cashback reward</h3>
            <p className="mt-1 text-xs leading-5 text-slate-500">
                Store Credit is added after the order is fully paid and completed.
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <InputSelect
                    label="Cashback type"
                    required
                    value={type}
                    options={[
                        { value: "percentage", label: "Percentage" },
                        { value: "fixed", label: "Fixed amount" },
                    ]}
                    onChange={(value) => onChange("cashback_type", value)}
                />
                <CommonInput
                    type="number"
                    label={type === "percentage" ? "Cashback (%)" : "Cashback amount"}
                    required
                    min={0.01}
                    max={type === "percentage" ? 100 : undefined}
                    value={settings.cashback_value ?? ""}
                    error={Boolean(errors["settings.cashback_value"]?.[0])}
                    errorMessage={errors["settings.cashback_value"]?.[0]}
                    onChange={(event) => onChange("cashback_value", event.target.value)}
                />
                <CommonInput
                    type="number"
                    label="Maximum cashback"
                    min={0.01}
                    placeholder="No maximum"
                    value={settings.maximum_cashback ?? ""}
                    error={Boolean(errors["settings.maximum_cashback"]?.[0])}
                    errorMessage={errors["settings.maximum_cashback"]?.[0]}
                    onChange={(event) => onChange("maximum_cashback", event.target.value)}
                />
            </div>
        </div>
    );
}
