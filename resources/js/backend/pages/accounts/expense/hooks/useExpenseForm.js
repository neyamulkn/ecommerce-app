import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { ROUTES } from "@backend/lib/routes";
import { expenseService } from "@backend/services/expenseService";
import { formatCurrency, getDefaultCurrencyCode } from "@backend/utils/currencyFormat";
import { calculateInvoiceTotals } from "@backend/utils/invoiceCalc";
import { toastNotify } from "@backend/utils/toast";

import {
    buildExpensePayload,
    addDays,
    createEmptyExpenseItem,
    createInitialExpenseForm,
    firstValidationMessages,
    hydrateExpenseForm,
} from "../expenseFormUtils";
import { useExpenseSourceOptions } from "../expenseSourceOptions";

export default function useExpenseForm({ expenseId, searchParams, onCancel, onSaved }) {
    const navigate = useNavigate();
    const isEdit = Boolean(expenseId);
    const { sourceOptions, moduleForType, typeForModule } = useExpenseSourceOptions();
    const initialCurrency = useMemo(() => getDefaultCurrencyCode(), []);
    const [form, setForm] = useState(() => createInitialExpenseForm(initialCurrency));
    const [categories, setCategories] = useState([]);
    const [recentPayees, setRecentPayees] = useState([]);
    const [defaultDueDays, setDefaultDueDays] = useState(7);
    const [customerChargesEnabled, setCustomerChargesEnabled] = useState(false);
    const [invoiceCreation, setInvoiceCreation] = useState("manual");
    const [invoiceStatus, setInvoiceStatus] = useState("draft");
    const defaultsApplied = useRef(false);
    const [loading, setLoading] = useState(isEdit);
    const [saving, setSaving] = useState(false);
    const [checkingDuplicate, setCheckingDuplicate] = useState(false);
    const [errors, setErrors] = useState({});
    const sourceLocked = searchParams.has("source_id") && (searchParams.has("module_key") || searchParams.has("source_type"));

    const patch = useCallback((values) => {
        setForm((current) => ({ ...current, ...values }));
    }, []);

    useEffect(() => {
        if (!isEdit) {
            const moduleKey = searchParams.get("module_key");
            const sourceType = searchParams.get("source_type");
            const sourceId = searchParams.get("source_id");

            if (moduleKey || sourceType || sourceId) {
                setForm((current) => ({
                    ...current,
                    source_type: sourceType || moduleKey || current.source_type,
                    module_key: moduleKey || sourceType || current.module_key,
                    source_id: sourceId || "",
                }));
            }
            return undefined;
        }

        const controller = new AbortController();
        expenseService.show(expenseId, { signal: controller.signal })
            .then((expense) => setForm(hydrateExpenseForm(expense, initialCurrency)))
            .catch((error) => {
                if (error.code !== "ERR_CANCELED") {
                    toastNotify.error(error.response?.data?.message || "Unable to load expense.");
                }
            })
            .finally(() => setLoading(false));

        return () => controller.abort();
    }, [expenseId, initialCurrency, isEdit, searchParams]);

    useEffect(() => {
        const sourceType = typeForModule(form.module_key);
        if (sourceType !== form.source_type) patch({ source_type: sourceType });
    }, [form.module_key, form.source_type, patch, typeForModule]);

    useEffect(() => {
        const controller = new AbortController();
        expenseService.options(form.module_key, { signal: controller.signal })
            .then((data) => {
                const dueDays = Number(data.form_defaults?.due_days ?? 7);
                setCategories(data.categories || []);
                setRecentPayees(data.recent_payees || []);
                setDefaultDueDays(dueDays);
                setCustomerChargesEnabled(Boolean(data.form_defaults?.enable_customer_charges));
                setInvoiceCreation(data.form_defaults?.customer_charge_invoice_creation || "manual");
                setInvoiceStatus(data.form_defaults?.customer_charge_invoice_status || "draft");
                if (!isEdit && !defaultsApplied.current) {
                    defaultsApplied.current = true;
                    setForm((current) => ({ ...current, due_date: addDays(current.expense_date, dueDays) }));
                }
            })
            .catch((error) => {
                if (error.code === "ERR_CANCELED") return;
                setCategories([]);
                setRecentPayees([]);
            });

        return () => controller.abort();
    }, [form.module_key, isEdit]);

    const quickCategories = useMemo(
        () => categories.filter((category) => category.is_quick).slice(0, 6),
        [categories],
    );

    useEffect(() => {
        if (!form.source_id || form.source_type === 'general') {
            patch({ customer_id: null, is_billable: false, charge_amount: null });
            return undefined;
        }
        const controller = new AbortController();
        expenseService.sourceContext(form.source_type, form.source_id, { signal: controller.signal })
            .then((context) => {
                if (!controller.signal.aborted) patch({ customer_id: context.customer_id, ...(context.currency && !isEdit ? { currency: context.currency } : {}), ...(!context.customer_id ? { is_billable: false, charge_amount: null } : {}) });
            }).catch((error) => {
                if (error.code !== 'ERR_CANCELED') setErrors((current) => ({ ...current, source_id: error.response?.data?.message || 'Unable to load the linked customer.' }));
            });
        return () => controller.abort();
    }, [form.source_id, form.source_type, isEdit, patch]);
    const totalPreview = useMemo(() => calculateInvoiceTotals(form.items, {
        taxType: form.totals.tax_type,
        taxValue: form.totals.tax_value,
    }), [form.items, form.totals]);

    const updateItem = useCallback((index, values) => {
        setForm((current) => ({
            ...current,
            items: current.items.map((item, itemIndex) => (
                itemIndex === index ? { ...item, ...values } : item
            )),
        }));
    }, []);

    const changeCategory = useCallback((index, value, option) => {
        updateItem(index, {
            category_id: value,
            item_name: option?.is_other ? "" : option?.label || "",
            is_other: Boolean(option?.is_other),
            is_custom: false,
        });
    }, [updateItem]);

    const addItem = useCallback((initialValues = {}) => {
        setForm((current) => ({
            ...current,
            items: [...current.items, { ...createEmptyExpenseItem(), ...initialValues }],
        }));
    }, []);

    const removeItem = useCallback((index) => {
        setForm((current) => ({
            ...current,
            items: current.items.filter((_, itemIndex) => itemIndex !== index),
        }));
    }, []);

    const changeSourceType = useCallback((sourceType) => {
        patch({
            source_type: sourceType,
            module_key: moduleForType(sourceType),
            source_id: "",
            customer_id: null,
            is_billable: false,
            charge_amount: null,
            items: [createEmptyExpenseItem()],
        });
    }, [moduleForType, patch]);

    const changePayment = useCallback((payment) => {
        setForm((current) => ({ ...current, payment }));
    }, []);

    const changeTotals = useCallback((field, value) => {
        setForm((current) => ({
            ...current,
            totals: { ...current.totals, [field]: value },
        }));
    }, []);

    const cancel = useCallback(() => {
        if (onCancel) {
            onCancel();
            return;
        }

        navigate(ROUTES.expense.list);
    }, [navigate, onCancel]);

    const findDuplicate = useCallback(async () => {
        if (isEdit) return null;

        setCheckingDuplicate(true);
        try {
            return await expenseService.checkDuplicate({
                source_type: form.source_id ? form.source_type : undefined,
                source_id: form.source_id || undefined,
                supplier_id: form.payee_mode === "supplier" ? form.supplier_id || undefined : undefined,
                paid_to: form.payee_mode === "custom" ? form.paid_to || undefined : undefined,
                reference_no: form.reference_no || undefined,
                expense_date: form.expense_date,
                total_amount: totalPreview.total,
            });
        } catch {
            return null;
        } finally {
            setCheckingDuplicate(false);
        }
    }, [form.source_id, form.source_type, form.expense_date, form.paid_to, form.payee_mode, form.reference_no, form.supplier_id, isEdit, totalPreview.total]);

    const submit = useCallback(async (action) => {
        setSaving(true);
        setErrors({});

        try {
            const payload = buildExpensePayload(form, action);
            const expense = isEdit
                ? await expenseService.update(expenseId, payload)
                : await expenseService.create(payload);
            toastNotify.success(isEdit
                ? `Expense ${expense.expense_no} updated successfully.`
                : `${expense.expense_no} created · ${formatCurrency(expense.total_amount, expense.currency)}`);
            if (onSaved) {
                onSaved(expense);
            } else {
                navigate(ROUTES.expense.details(expense.id), { replace: true });
            }
        } catch (error) {
            setErrors(firstValidationMessages(error.response?.data?.errors));
            toastNotify.error(error.response?.data?.message || "Unable to save expense.");
        } finally {
            setSaving(false);
        }
    }, [expenseId, form, isEdit, navigate, onSaved]);

    return {
        form,
        categories,
        quickCategories,
        recentPayees,
        defaultDueDays,
        customerChargesEnabled,
        invoiceCreation,
        invoiceStatus,
        sourceOptions,
        sourceLocked,
        totalPreview,
        loading,
        saving,
        checkingDuplicate,
        errors,
        patch,
        updateItem,
        changeCategory,
        addItem,
        removeItem,
        changeSourceType,
        changePayment,
        changeTotals,
        cancel,
        findDuplicate,
        submit,
    };
}
