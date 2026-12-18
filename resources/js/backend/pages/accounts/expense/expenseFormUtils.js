import { getAdminDateInputValue } from "@backend/utils/adminDateTimeFormat";
import { formatCurrency, getDefaultCurrencyCode } from "@backend/utils/currencyFormat";

export function today() {
    return getAdminDateInputValue();
}

export function addDays(date, days) {
    if (!date) return "";
    const [year, month, day] = date.split("-").map(Number);
    const value = new Date(Date.UTC(year, month - 1, day));
    value.setUTCDate(value.getUTCDate() + Number(days || 0));
    return value.toISOString().slice(0, 10);
}

export function createEmptyExpenseItem() {
    return { category_id: "", item_name: "", description: "", quantity: 1, unit_price: 0 };
}

export function createInitialExpenseForm(defaultCurrency = getDefaultCurrencyCode(), defaultDueDays = 7) {
    return {
        source_type: "general",
        module_key: "general",
        source_id: "",
        customer_id: null,
        is_billable: false,
        charge_amount: null,
        payee_mode: "custom",
        supplier_id: "",
        supplier_name: "",
        paid_to: "",
        reference_no: "",
        expense_date: today(),
        due_date: addDays(today(), defaultDueDays),
        currency: defaultCurrency,
        items: [createEmptyExpenseItem()],
        totals: {
            tax_type: "fixed",
            tax_value: 0,
        },
        pay_now: false,
        existing_paid_amount: 0,
        payment: createEmptyPayment(),
        attachments: [],
        payment_attachment: null,
        internal_note: "",
    };
}

export function hydrateExpenseForm(expense, defaultCurrency = getDefaultCurrencyCode()) {
    return {
        ...createInitialExpenseForm(defaultCurrency),
        status: expense.status,
        source_type: expense.related_record?.meta?.type || expense.module_key || "general",
        module_key: expense.module_key || "general",
        source_id: expense.source_id ? String(expense.source_id) : "",
        customer_id: expense.customer_id,
        is_billable: Boolean(expense.is_billable),
        charge_amount: expense.charge_amount ?? null,
        payee_mode: expense.supplier_id ? "supplier" : "custom",
        supplier_id: expense.supplier_id ? String(expense.supplier_id) : "",
        supplier_name: expense.supplier_name || "",
        paid_to: expense.paid_to || "",
        reference_no: expense.reference_no || "",
        expense_date: expense.expense_date,
        due_date: expense.due_date || "",
        currency: expense.currency || defaultCurrency,
        existing_paid_amount: Number(expense.paid_amount || 0),
        items: expense.items?.length
            ? expense.items.map((item) => ({
                category_id: item.category_id ? String(item.category_id) : "",
                item_name: item.item_name,
                description: item.description || "",
                quantity: item.quantity,
                unit_price: item.unit_price,
                is_other: item.is_other,
            }))
            : [createEmptyExpenseItem()],
        totals: {
            tax_type: expense.tax_type,
            tax_value: expense.tax_value,
        },
        internal_note: expense.internal_note || "",
    };
}

export function buildExpensePayload(form, action) {
    return {
        module_key: form.module_key === "general" ? null : form.module_key,
        source_type: form.source_id ? form.source_type : null,
        source_id: form.source_id || null,
        is_billable: Boolean(form.is_billable),
        charge_amount: form.is_billable && form.charge_amount !== null ? Number(form.charge_amount) : null,
        supplier_id: form.payee_mode === "supplier" ? form.supplier_id || null : null,
        supplier_name: form.supplier_name || null,
        paid_to: form.payee_mode === "custom" ? form.paid_to || null : null,
        reference_no: form.reference_no || null,
        expense_date: form.expense_date,
        due_date: form.due_date || null,
        items: form.items.map(({ category_id, item_name, description, quantity, unit_price, is_custom }) => ({
            category_id: is_custom ? null : Number(category_id) || null,
            custom_category_name: is_custom || !category_id ? item_name.trim() : undefined,
            item_name,
            description: description || null,
            quantity: Number(quantity),
            unit_price: Number(unit_price),
        })),
        discount_type: "fixed",
        discount_value: 0,
        additional_charge: 0,
        round_off: 0,
        ...form.totals,
        action,
        pay_now: form.pay_now,
        payment: form.pay_now ? paymentPayload(form.payment) : undefined,
        attachments: form.attachments,
        payment_attachment: form.payment_attachment,
        internal_note: form.internal_note || null,
    };
}

export function inputClass(error = false) {
    return `w-full rounded-lg border bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-cPrimary500/20 ${
        error ? "border-rose-300" : "border-slate-200"
    }`;
}

export function firstValidationMessages(errors = {}) {
    return Object.fromEntries(
        Object.entries(errors).map(([key, messages]) => [key, Array.isArray(messages) ? messages[0] : messages]),
    );
}

export function duplicateExpenseWarning(expense) {
    const payee = expense.supplier?.name || expense.supplier_name || expense.paid_to || "the same payee";
    const amount = formatCurrency(expense.total_amount, expense.currency);

    return `${expense.expense_no} already records ${amount} for ${payee} on ${expense.expense_date}. Save only if this is a separate expense.`;
}

function createEmptyPayment() {
    return {
        amount: "",
        date: today(),
        method: "",
        method_info: "",
        reference_no: "",
        note: "",
        payment_details: {},
    };
}

function paymentPayload(payment) {
    return {
        amount: Number(payment.amount),
        date: payment.date,
        method: payment.method,
        method_info: payment.method_info || null,
        reference_no: payment.reference_no || null,
        note: payment.note || null,
        meta: { payment_details: payment.payment_details },
    };
}
