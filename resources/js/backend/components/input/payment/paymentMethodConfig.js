const METHOD_DESCRIPTIONS = {
    cash: "Pay directly in cash.",
    bank: "Transfer funds to a bank or financial institution.",
    mobile_wallet: "Send funds using a mobile wallet or mobile money account.",
    card: "Process a credit or debit card payment.",
    cheque: "Issue payment by cheque or check.",
    other: "Use this configured payment method.",
};

const PAYOUT_METHOD_FIELDS = {
    cash: [
        { name: "primary_info", label: "Payment Location", placeholder: "e.g. Head office cash counter" },
        { name: "secondary_info", label: "Payment Instructions", placeholder: "e.g. Collect with a valid ID" },
    ],
    bank_transfer: [
        { name: "primary_info", label: "Bank / Institution", placeholder: "Bank or financial institution name", required: true },
        { name: "secondary_info", label: "Account / IBAN", placeholder: "Account number, IBAN or routing identifier", required: true, sensitive: true },
    ],
    mobile_wallet: [
        { name: "primary_info", label: "Mobile Wallet Provider", placeholder: "e.g. M-Pesa, GCash or bKash", required: true },
        { name: "secondary_info", label: "Mobile Number / Wallet ID", placeholder: "Phone number or mobile wallet identifier", required: true, sensitive: true },
    ],
    cheque: [
        { name: "primary_info", label: "Payee / Bank Info", placeholder: "Payee name or preferred bank", required: true },
        { name: "secondary_info", label: "Delivery / Collection Instructions", placeholder: "How the recipient should receive the cheque", required: true },
    ],
    other: [
        { name: "primary_info", label: "Payment / Provider Info", placeholder: "Payment method or provider name", required: true },
        { name: "secondary_info", label: "Account / Payment Instructions", placeholder: "Account identifier or payment instructions", required: true },
    ],
};

const PAYOUT_CONTEXTS = {
    default: { title: "Payout Method", description: "Choose where this recipient should receive payments.", placeholder: "Select payout method..." },
    salary: { title: "Salary Payment Method", description: "Choose where this employee should receive salary.", placeholder: "Select salary payment method..." },
    customer: { title: "Customer Payout Method", description: "Choose where this customer should receive refunds or credits.", placeholder: "Select customer payout method..." },
    agent: { title: "Agent Payout Method", description: "Choose where this agent should receive commissions and payouts.", placeholder: "Select agent payout method..." },
    supplier: { title: "Supplier Payment Method", description: "Choose where this supplier should receive payments.", placeholder: "Select supplier payment method..." },
    referral: { title: "Referral Payout Method", description: "Choose where referral rewards should be paid.", placeholder: "Select referral payout method..." },
};

function normalizePaymentMethod(option) {
    const type = option.type || option.configuration?.type || "other";

    return {
        id: option.id,
        value: option.key,
        label: option.name,
        logo: option.logo || "",
        type,
        usages: Array.isArray(option.usages) ? option.usages : [],
        description: option.description || METHOD_DESCRIPTIONS[type] || METHOD_DESCRIPTIONS.other,
    };
}

function getPaymentReferenceConfig(method, methodType) {
    const type = methodType || "other";

    if (type === "cash") return { show: true, required: false, label: "Cash Receipt No.", placeholder: "Enter cash receipt number (optional)" };
    if (type === "bank") return { show: true, required: true, label: "Reference / Transaction No.", placeholder: "Enter bank transfer reference" };
    if (type === "mobile_wallet") return { show: true, required: true, label: "Transaction ID", placeholder: "Enter mobile wallet transaction ID" };
    if (type === "card") return { show: true, required: true, label: "Approval / Transaction No.", placeholder: "Enter card approval or transaction number" };
    if (type === "cheque") return { show: true, required: true, label: "Cheque / Reference No.", placeholder: "Enter cheque or reference number" };

    return { show: Boolean(method), required: false, label: "Reference / Transaction No.", placeholder: "Enter payment reference (optional)" };
}

function getPayoutMethodFields(methodOrType) {
    const type = methodOrType === "bank" ? "bank_transfer" : methodOrType;
    return PAYOUT_METHOD_FIELDS[type] || PAYOUT_METHOD_FIELDS.other;
}

function getPayoutContext(context) {
    return PAYOUT_CONTEXTS[context] || PAYOUT_CONTEXTS.default;
}

/**
 * The reference the server asks for on money received (PaymentMethodDetails), for a form whose reference field is
 * not a named field the wizard checks by itself. Provider info is a named field in PaymentMethodDetails, so it is not repeated here.
 */
function missingReferenceError(form, methodType) {
    const details = form.payment_details || {};
    const reference = details.reference_no || details.transaction_id || details.approval_code || details.cheque_no || details.receipt_no;
    const received = form.payment_method && Number(form.paid_amount || 0) > 0 && form.billing_source !== "existing_invoice";

    return received && ["bank", "mobile_wallet", "card", "cheque"].includes(methodType) && !reference
        ? { "payment_details.reference_no": "Reference / Transaction No. is required for this payment method." }
        : {};
}

export {
    PAYOUT_CONTEXTS,
    getPaymentReferenceConfig,
    getPayoutContext,
    getPayoutMethodFields,
    normalizePaymentMethod,
    missingReferenceError,
};
