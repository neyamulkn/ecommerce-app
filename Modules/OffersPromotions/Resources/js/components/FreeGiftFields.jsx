import CommonInput from "@backend/components/input/CommonInput";
import EcommerceRecordPicker from "@module/Ecommerce/Resources/js/backend/pages/coupons/components/CouponRecordPicker";

export default function FreeGiftFields({ settings, errors = {}, dataService, onChange }) {
    return (
        <div className="mt-5 rounded-xl bg-slate-50 p-4 sm:p-5">
            <h3 className="font-semibold text-slate-900">Gift settings</h3>
            <p className="mt-1 text-xs leading-5 text-slate-500">
                Choose the gift products. Eligible customers add one of these products to their cart
                and its eligible quantity becomes free.
            </p>

            <div className="mt-4 max-w-sm">
                <CommonInput
                    type="number"
                    label="Free gift quantity"
                    required
                    min={1}
                    max={100}
                    value={settings.gift_quantity ?? 1}
                    error={Boolean(errors["settings.gift_quantity"]?.[0])}
                    errorMessage={errors["settings.gift_quantity"]?.[0]}
                    onChange={(event) => onChange("gift_quantity", event.target.value)}
                />
            </div>

            <div className="mt-4">
                <p className="mb-2 text-sm font-medium text-slate-800">Gift products</p>
                <EcommerceRecordPicker
                    type="products"
                    name="settings.reward_product_ids"
                    required
                    dataService={dataService}
                    maxSelected={100}
                    value={settings.reward_product_ids || []}
                    onChange={(value) => onChange("reward_product_ids", value)}
                    error={errors["settings.reward_product_ids"]?.[0]}
                />
            </div>
        </div>
    );
}
