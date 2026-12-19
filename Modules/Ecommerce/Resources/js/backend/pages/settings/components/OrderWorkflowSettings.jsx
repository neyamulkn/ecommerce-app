import { BadgeCheck, CreditCard, ShieldCheck, ShoppingCart, UserRoundCheck, WalletCards } from "lucide-react";

import {
    NumberField,
    OptionalAmountField,
    SettingCard,
    Toggle,
} from "./EcommerceSettingControls";

const workflowSteps = [
    ["1", "Checkout", "Who can order and how long carts remain active."],
    ["2", "Order approval", "Which orders are confirmed automatically or reviewed."],
    ["3", "Payment handling", "What happens after a payment is verified."],
    ["4", "Store Credit", "Fast refunds customers can reuse at checkout."],
];

export default function OrderWorkflowSettings({ settings, canEdit, updateSection }) {
    const automationEnabled = settings.order_approval.automation_enabled;
    const returningCustomerEnabled =
        automationEnabled && settings.order_approval.auto_confirm_returning_customers;

    return (
        <div className="space-y-8">
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                {workflowSteps.map(([step, title, description]) => (
                    <div key={step} className="flex gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-blue-600 text-xs font-bold text-white">
                            {step}
                        </span>
                        <div>
                            <p className="text-sm font-semibold text-slate-900">{title}</p>
                            <p className="mt-0.5 text-xs leading-5 text-slate-500">{description}</p>
                        </div>
                    </div>
                ))}
            </div>

            <WorkflowSection number="1" title="Checkout" description="Set customer access and temporary cart lifetime.">
                <div className="grid gap-5 xl:grid-cols-2">
                    <SettingCard
                        icon={UserRoundCheck}
                        title="Customer checkout"
                        description="Control who can place an order during storefront checkout."
                    >
                        <Toggle
                            checked={settings.checkout.allow_guest_checkout}
                            onChange={(value) => updateSection("checkout", "allow_guest_checkout", value)}
                            title="Allow guest checkout"
                            note="Customers can order without creating an account."
                            disabled={!canEdit}
                        />
                        <Toggle
                            checked={settings.checkout.allow_login_during_checkout}
                            onChange={(value) => updateSection("checkout", "allow_login_during_checkout", value)}
                            title="Allow login during checkout"
                            note="A guest can sign in and keep the current cart."
                            disabled={!canEdit}
                        />
                        <Toggle
                            checked={settings.checkout.allow_account_creation}
                            onChange={(value) => updateSection("checkout", "allow_account_creation", value)}
                            title="Allow account creation"
                            note="Customers may create an account from checkout."
                            disabled={!canEdit}
                        />
                    </SettingCard>

                    <SettingCard
                        icon={ShoppingCart}
                        title="Cart & checkout lifetime"
                        description="Retain temporary carts and sessions only as long as needed."
                    >
                        <NumberField
                            label="Guest cart expires after"
                            suffix="days"
                            value={settings.checkout.guest_cart_expiry_days}
                            min={1}
                            max={365}
                            disabled={!canEdit}
                            onChange={(value) => updateSection("checkout", "guest_cart_expiry_days", value)}
                        />
                        <NumberField
                            label="Checkout session expires after"
                            suffix="minutes"
                            value={settings.checkout.checkout_session_minutes}
                            min={10}
                            max={1440}
                            disabled={!canEdit}
                            onChange={(value) => updateSection("checkout", "checkout_session_minutes", value)}
                        />
                        <OptionalAmountField
                            label="Free shipping from"
                            note="Orders at or above this amount ship free, and the cart shows how much is left. Leave empty to turn it off."
                            placeholder="Off"
                            value={settings.checkout.free_shipping_minimum}
                            disabled={!canEdit}
                            onChange={(value) => updateSection("checkout", "free_shipping_minimum", value)}
                        />
                    </SettingCard>
                </div>
            </WorkflowSection>

            <WorkflowSection number="2" title="Order approval" description="Keep manual review as the default, then enable safe automation rules.">
                <div className="space-y-5">
                    <SettingCard
                        icon={ShieldCheck}
                        title="Order confirmation"
                        description="Enable automation only when the store is ready."
                    >
                        <Toggle
                            checked={automationEnabled}
                            onChange={(value) => updateSection("order_approval", "automation_enabled", value)}
                            title="Automatically confirm eligible orders"
                            note="Orders that do not match an enabled rule remain pending for admin review."
                            disabled={!canEdit}
                        />
                    </SettingCard>

                    <div className="grid gap-5 xl:grid-cols-2">
                        <SettingCard
                            icon={UserRoundCheck}
                            title="Trusted returning customers"
                            description="Use successful order history to reduce repeat manual reviews."
                        >
                            <Toggle
                                checked={settings.order_approval.auto_confirm_returning_customers}
                                onChange={(value) => updateSection("order_approval", "auto_confirm_returning_customers", value)}
                                title="Confirm returning customer orders"
                                note="Only completed orders count toward customer history."
                                disabled={!canEdit || !automationEnabled}
                            />
                            <NumberField
                                label="Completed orders required"
                                suffix="orders"
                                value={settings.order_approval.completed_orders_required}
                                min={1}
                                max={100}
                                disabled={!canEdit || !returningCustomerEnabled}
                                onChange={(value) => updateSection("order_approval", "completed_orders_required", value)}
                            />
                        </SettingCard>

                        <SettingCard
                            icon={BadgeCheck}
                            title="Orders that always need review"
                            description="These safety rules take priority over automatic confirmation."
                        >
                            <Toggle
                                checked={settings.order_approval.always_review_guest_orders}
                                onChange={(value) => updateSection("order_approval", "always_review_guest_orders", value)}
                                title="Always review guest orders"
                                note="Orders without a signed-in customer stay pending."
                                disabled={!canEdit || !automationEnabled}
                            />
                            <OptionalAmountField
                                label="Review orders above"
                                note="Leave empty when order value should not force manual review."
                                value={settings.order_approval.review_orders_above}
                                disabled={!canEdit || !automationEnabled}
                                onChange={(value) => updateSection("order_approval", "review_orders_above", value)}
                            />
                        </SettingCard>
                    </div>
                </div>
            </WorkflowSection>

            <WorkflowSection number="3" title="Payment handling" description="Choose what happens after an order invoice is fully paid.">
                <SettingCard
                    icon={CreditCard}
                    title="After full payment"
                    description="Applies to payments recorded and verified against the order invoice."
                >
                    <Toggle
                        checked={settings.payment_handling.auto_confirm_fully_paid_orders}
                        onChange={(value) => updateSection("payment_handling", "auto_confirm_fully_paid_orders", value)}
                        title="Confirm fully paid orders automatically"
                        note="Guest and high-value review rules still take priority."
                        disabled={!canEdit || !automationEnabled}
                    />
                    <p className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm leading-6 text-blue-900">
                        Cash on delivery stays unpaid until collection. Bank transfer stays unpaid until an admin records or verifies it.
                    </p>
                    <label className="block text-sm font-semibold text-slate-800">
                        Cancel orders that were never paid online after (hours)
                        <input
                            type="number"
                            min="0"
                            max="720"
                            disabled={!canEdit}
                            value={settings.payment_handling.release_unpaid_online_after_hours ?? 3}
                            onChange={(event) => updateSection("payment_handling", "release_unpaid_online_after_hours", Number(event.target.value))}
                            className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 px-3 font-normal outline-none focus:border-blue-500"
                        />
                        <span className="mt-1 block text-xs font-normal leading-5 text-slate-500">
                            The stock goes back on sale. The customer can pay again until then. 0 keeps the orders.
                        </span>
                    </label>
                </SettingCard>
            </WorkflowSection>

            <WorkflowSection number="4" title="Store Credit" description="Offer fast, account-based refunds that customers can reuse at checkout.">
                <div className="grid gap-5 xl:grid-cols-2">
                    <SettingCard
                        icon={WalletCards}
                        title="Store Credit availability"
                        description="Credit is account-only and cannot be withdrawn or transferred."
                    >
                        <Toggle
                            checked={settings.store_credit.enabled}
                            onChange={(value) => updateSection("store_credit", "enabled", value)}
                            title="Enable Store Credit"
                            note="Admins can refund registered customers to Store Credit."
                            disabled={!canEdit}
                        />
                        <Toggle
                            checked={settings.store_credit.allow_at_checkout}
                            onChange={(value) => updateSection("store_credit", "allow_at_checkout", value)}
                            title="Allow Store Credit at checkout"
                            note="Signed-in customers can apply all or part of their available balance."
                            disabled={!canEdit || !settings.store_credit.enabled}
                        />
                    </SettingCard>

                    <SettingCard
                        icon={ShieldCheck}
                        title="Refund preference"
                        description="Original payment remains the safe default."
                    >
                        <Toggle
                            checked={settings.store_credit.allow_customer_refund_choice}
                            onChange={(value) => updateSection("store_credit", "allow_customer_refund_choice", value)}
                            title="Let customers request Store Credit"
                            note="The admin still reviews and approves the final refund."
                            disabled={!canEdit || !settings.store_credit.enabled}
                        />
                        <label className={!canEdit || !settings.store_credit.enabled ? "block opacity-60" : "block"}>
                            <span className="text-sm font-medium text-slate-700">Default refund destination</span>
                            <select
                                value={settings.store_credit.default_refund_destination}
                                disabled={!canEdit || !settings.store_credit.enabled}
                                onChange={(event) => updateSection("store_credit", "default_refund_destination", event.target.value)}
                                className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-500 disabled:bg-slate-50"
                            >
                                <option value="original_payment">Original payment method</option>
                                <option value="store_credit">Store Credit</option>
                            </select>
                        </label>
                    </SettingCard>
                </div>
            </WorkflowSection>
        </div>
    );
}

function WorkflowSection({ number, title, description, children }) {
    return (
        <section className="space-y-4">
            <div className="flex items-start gap-3 border-b border-slate-200 pb-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-blue-50 text-sm font-bold text-blue-700">
                    {number}
                </span>
                <div>
                    <h3 className="font-semibold text-slate-950">{title}</h3>
                    <p className="mt-0.5 text-sm text-slate-500">{description}</p>
                </div>
            </div>
            {children}
        </section>
    );
}
