import MultiSelectDropdown from "@backend/components/input/MultiSelectDropdown";
import { ToggleButton } from "@backend/components/input/toggle";

export default function CheckoutEligibilityFields({
    firstOrder,
    paymentMethodKeys,
    paymentMethods,
    allowPaymentMethods = true,
    errors = {},
    onFirstOrderChange,
    onPaymentMethodsChange,
}) {
    return (
        <div className="grid gap-4 lg:grid-cols-2">
            <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4">
                <div>
                    <p className="text-sm font-semibold text-slate-900">First order only</p>
                    <p className="mt-1 text-xs leading-5 text-slate-500">
                        Only signed-in customers without a previous non-cancelled order qualify.
                    </p>
                </div>
                <ToggleButton
                    tooltip={false}
                    isActive={Boolean(firstOrder)}
                    onClick={onFirstOrderChange}
                />
            </div>

            {allowPaymentMethods ? (
            <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="mb-2 text-sm font-semibold text-slate-900">Payment methods</p>
                <MultiSelectDropdown
                    name="eligibility_rules.checkout.payment_method_keys"
                    value={paymentMethodKeys || []}
                    options={paymentMethods || []}
                    placeholder="Any payment method"
                    searchPlaceholder="Search payment methods..."
                    error={errors["eligibility_rules.checkout.payment_method_keys"]?.[0]}
                    onChange={onPaymentMethodsChange}
                />
                <p className="mt-2 text-xs leading-5 text-slate-500">
                    Leave empty to allow every available payment method.
                </p>
            </div>
            ) : null}
        </div>
    );
}
