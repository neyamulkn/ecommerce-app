import CommonInput from "@backend/components/input/CommonInput";
import InputSelect from "@backend/components/input/InputSelect";

export default function FreeShippingFields({ settings, errors = {}, onChange }) {
    const benefit = settings.shipping_benefit || "full";

    return (
        <div className="mt-5 rounded-xl bg-slate-50 p-4 sm:p-5">
            <h3 className="font-semibold text-slate-900">Shipping benefit</h3>
            <p className="mt-1 text-xs leading-5 text-slate-500">
                The discount applies only to shipping charges from eligible physical products.
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <InputSelect
                    label="Shipping discount"
                    required
                    value={benefit}
                    options={[
                        { value: "full", label: "Free shipping" },
                        { value: "capped", label: "Discount up to a limit" },
                    ]}
                    onChange={(value) => onChange("shipping_benefit", value)}
                />
                {benefit === "capped" ? (
                    <CommonInput
                        type="number"
                        label="Maximum shipping discount"
                        required
                        min={0.01}
                        value={settings.maximum_shipping_discount ?? ""}
                        error={Boolean(errors["settings.maximum_shipping_discount"]?.[0])}
                        errorMessage={errors["settings.maximum_shipping_discount"]?.[0]}
                        onChange={(event) =>
                            onChange("maximum_shipping_discount", event.target.value)
                        }
                    />
                ) : null}
            </div>
        </div>
    );
}
