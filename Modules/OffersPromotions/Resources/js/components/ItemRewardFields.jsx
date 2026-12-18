import CommonInput from "@backend/components/input/CommonInput";
import InputSelect from "@backend/components/input/InputSelect";
import { ToggleButton } from "@backend/components/input/toggle";
import EcommerceRecordPicker from "@module/Ecommerce/Resources/js/backend/pages/coupons/components/CouponRecordPicker";

export default function ItemRewardFields({ benefitType, settings, errors = {}, dataService, onChange }) {
    const crossSell = benefitType === "cross_sell";
    const rewardScope = crossSell ? "specific_products" : settings.reward_scope || "same_products";
    const rewardKind =
        settings.reward_discount_type === "percentage" &&
        Number(settings.reward_discount_value) === 100
            ? "free"
            : settings.reward_discount_type || "percentage";

    const changeRewardKind = (value) => {
        if (value === "free") {
            onChange("reward_discount_type", "percentage");
            onChange("reward_discount_value", 100);
            return;
        }
        onChange("reward_discount_type", value);
        onChange("reward_discount_value", "");
    };

    return (
        <div className="mt-5 rounded-xl bg-slate-50 p-4 sm:p-5">
            <h3 className="font-semibold text-slate-900">
                {crossSell ? "Qualifying purchase and add-on reward" : "Buy and get rules"}
            </h3>
            <p className="mt-1 text-xs leading-5 text-slate-500">
                Customers add both qualifying and reward items to the cart. The reward discount is
                applied automatically.
            </p>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <CommonInput
                    type="number"
                    label="Customer buys"
                    required
                    min={1}
                    value={settings.buy_quantity ?? 1}
                    error={Boolean(errors["settings.buy_quantity"]?.[0])}
                    errorMessage={errors["settings.buy_quantity"]?.[0]}
                    onChange={(event) => onChange("buy_quantity", event.target.value)}
                />
                <CommonInput
                    type="number"
                    label="Customer gets"
                    required
                    min={1}
                    value={settings.reward_quantity ?? 1}
                    error={Boolean(errors["settings.reward_quantity"]?.[0])}
                    errorMessage={errors["settings.reward_quantity"]?.[0]}
                    onChange={(event) => onChange("reward_quantity", event.target.value)}
                />
                {!crossSell ? (
                    <InputSelect
                        label="Reward product"
                        required
                        value={rewardScope}
                        options={[
                            { value: "same_products", label: "Same qualifying products" },
                            { value: "specific_products", label: "Selected reward products" },
                        ]}
                        onChange={(value) => onChange("reward_scope", value)}
                    />
                ) : null}
                <InputSelect
                    label="Reward"
                    required
                    value={rewardKind}
                    options={[
                        { value: "free", label: "Free" },
                        { value: "percentage", label: "Percentage discount" },
                        { value: "fixed", label: "Fixed amount off each reward item" },
                    ]}
                    onChange={changeRewardKind}
                />
                {rewardKind !== "free" ? (
                    <CommonInput
                        type="number"
                        label={rewardKind === "percentage" ? "Reward discount (%)" : "Amount off"}
                        required
                        min={0.01}
                        max={rewardKind === "percentage" ? 100 : undefined}
                        value={settings.reward_discount_value ?? ""}
                        error={Boolean(errors["settings.reward_discount_value"]?.[0])}
                        errorMessage={errors["settings.reward_discount_value"]?.[0]}
                        onChange={(event) => onChange("reward_discount_value", event.target.value)}
                    />
                ) : null}
                <CommonInput
                    type="number"
                    label="Maximum reward quantity per order"
                    min={1}
                    placeholder="No maximum"
                    value={settings.max_reward_quantity ?? ""}
                    error={Boolean(errors["settings.max_reward_quantity"]?.[0])}
                    errorMessage={errors["settings.max_reward_quantity"]?.[0]}
                    onChange={(event) => onChange("max_reward_quantity", event.target.value)}
                />
            </div>

            {rewardScope === "specific_products" ? (
                <div className="mt-4">
                    <p className="mb-2 text-sm font-medium text-slate-800">Reward products</p>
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
            ) : null}

            <div className="mt-4 flex items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white p-4">
                <div>
                    <p className="text-sm font-semibold text-slate-900">Repeat for more quantities</p>
                    <p className="mt-1 text-xs text-slate-500">
                        Example: Buy 1 Get 1 repeats when the customer adds 4 items.
                    </p>
                </div>
                <ToggleButton
                    tooltip={false}
                    isActive={Boolean(settings.repeat_reward)}
                    onClick={(value) => onChange("repeat_reward", value)}
                />
            </div>
        </div>
    );
}
