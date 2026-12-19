import {
    DndContext,
    KeyboardSensor,
    PointerSensor,
    closestCenter,
    useSensor,
    useSensors,
} from "@dnd-kit/core";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import {
    SortableContext,
    arrayMove,
    sortableKeyboardCoordinates,
    useSortable,
    verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
    ArrowDownToLine,
    ArrowUpFromLine,
    Edit3,
    GripVertical,
    KeyRound,
    Plus,
    Trash2,
    WalletCards,
    X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import CommonButton from "@backend/components/button/Button";
import SecondaryButton from "@backend/components/button/SecondaryButton";
import InputSelect from "@backend/components/input/InputSelect";
import ImagePickerControl from "@backend/components/media/image/ImagePickerControl";
import useCan from "@backend/hooks/useCan";
import { AppModal } from "@backend/modal/AppModal";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { notifyPaymentMethodsChanged } from "@backend/components/input/payment";
import { paymentMethodService } from "@backend/services/paymentMethodService";
import { toastNotify } from "@backend/utils/toast";

import { SettingsCard } from "../components";

const EMPTY_FORM = {
    name: "",
    logo: "",
    direction: "both",
    is_active: "active",
    is_checkout_enabled: false,
    checkout_instructions: "",
    requires_checkout_reference: false,
    allows_checkout_proof: false,
};

const DIRECTION_OPTIONS = [
    {
        value: "receive",
        label: "Receive Payment",
        description: "Use when customers or other parties pay your company.",
        icon: ArrowDownToLine,
    },
    {
        value: "pay",
        label: "Make Payment",
        description: "Use for expenses, refunds, salaries, suppliers, and payouts.",
        icon: ArrowUpFromLine,
    },
    {
        value: "both",
        label: "Both",
        description: "Available for receiving and making payments.",
        icon: WalletCards,
    },
];

const STATUS_OPTIONS = [
    { value: "active", label: "Active" },
    { value: "inactive", label: "Inactive" },
];

const inputClass =
    "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-cPrimary600";

export default function PaymentMethodsSettings() {
    const can = useCan();
    const canManage = can("settings-edit");
    const confirmModal = useConfirmAlertModalHook();
    const [methods, setMethods] = useState([]);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [ordering, setOrdering] = useState(false);
    const [formOpen, setFormOpen] = useState(false);
    const [editing, setEditing] = useState(null);
    const [form, setForm] = useState(EMPTY_FORM);
    const [errors, setErrors] = useState({});
    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
    );

    const loadMethods = useCallback(async () => {
        setLoading(true);
        try {
            const response = await paymentMethodService.list();
            setMethods(response.data?.data?.items || []);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to load payment methods.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadMethods();
    }, [loadMethods]);

    const methodIds = useMemo(() => methods.map((method) => method.id), [methods]);

    const closeForm = () => {
        setFormOpen(false);
        setEditing(null);
        setForm(EMPTY_FORM);
        setErrors({});
    };

    const openCreate = () => {
        setEditing(null);
        setForm(EMPTY_FORM);
        setErrors({});
        setFormOpen(true);
    };

    const openEdit = (method) => {
        setEditing(method);
        setForm({
            name: method.name || "",
            logo: method.logo || "",
            direction: method.direction || "both",
            is_active: method.is_active ? "active" : "inactive",
            is_checkout_enabled: Boolean(method.is_checkout_enabled),
            checkout_instructions: method.checkout_instructions || "",
            requires_checkout_reference: Boolean(method.requires_checkout_reference),
            allows_checkout_proof: Boolean(method.allows_checkout_proof),
        });
        setErrors({});
        setFormOpen(true);
    };

    const setValue = (key, value) => {
        setForm((current) => ({
            ...current,
            [key]: value,
            ...(key === "direction" && value === "pay" ? { is_checkout_enabled: false } : {}),
        }));
        setErrors((current) => ({ ...current, [key]: undefined }));
    };

    const handleSave = async () => {
        setSaving(true);
        setErrors({});
        try {
            const payload = editing?.is_system
                ? {
                      direction: form.direction,
                      logo: form.logo || null,
                      is_active: form.is_active === "active",
                      is_checkout_enabled: form.is_checkout_enabled,
                      checkout_instructions: form.checkout_instructions.trim() || null,
                      requires_checkout_reference: form.requires_checkout_reference,
                      allows_checkout_proof: form.allows_checkout_proof,
                  }
                : {
                      name: form.name.trim(),
                      logo: form.logo || null,
                      direction: form.direction,
                      is_checkout_enabled: form.is_checkout_enabled,
                      checkout_instructions: form.checkout_instructions.trim() || null,
                      requires_checkout_reference: form.requires_checkout_reference,
                      allows_checkout_proof: form.allows_checkout_proof,
                      ...(editing ? { is_active: form.is_active === "active" } : {}),
                  };
            const response = editing
                ? await paymentMethodService.update(editing.id, payload)
                : await paymentMethodService.create(payload);

            toastNotify.success(response.data?.message || "Payment method saved.");
            closeForm();
            notifyPaymentMethodsChanged();
            await loadMethods();
        } catch (error) {
            if (error.response?.status === 422) {
                setErrors(error.response?.data?.errors || {});
            }
            toastNotify.error(error.response?.data?.message || "Failed to save payment method.");
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (method) => {
        const confirmed = await confirmModal.configAlertModal({
            title: `Delete ${method.name}?`,
            message:
                "Delete is available only when this method has never been used. Otherwise, edit it and set the status to Inactive.",
            confirmText: "Delete Method",
        });

        if (!confirmed) return;

        try {
            const response = await paymentMethodService.remove(method.id);
            toastNotify.success(response.data?.message || "Payment method deleted.");
            confirmModal.handleAlertClose();
            notifyPaymentMethodsChanged();
            await loadMethods();
        } catch (error) {
            confirmModal.handleAlertClose();
            const validationMessage = Object.values(error.response?.data?.errors || {}).flat()[0];
            toastNotify.error(
                validationMessage ||
                    error.response?.data?.message ||
                    "Failed to delete payment method."
            );
        }
    };

    const handleDragEnd = async ({ active, over }) => {
        if (!canManage || ordering || !over || active.id === over.id) return;

        const oldIndex = methods.findIndex((method) => method.id === active.id);
        const newIndex = methods.findIndex((method) => method.id === over.id);
        if (oldIndex < 0 || newIndex < 0) return;

        const previousMethods = methods;
        const nextMethods = arrayMove(methods, oldIndex, newIndex);
        setMethods(nextMethods);
        setOrdering(true);

        try {
            await paymentMethodService.reorder(nextMethods.map((method) => method.id));
            notifyPaymentMethodsChanged();
            toastNotify.success("Payment method order updated.");
        } catch (error) {
            setMethods(previousMethods);
            toastNotify.error(
                error.response?.data?.message || "Failed to update payment method order."
            );
        } finally {
            setOrdering(false);
        }
    };

    return (
        <div className="space-y-6">
            <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <h2 className="text-lg font-semibold text-slate-950">Payment Methods</h2>
                        <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">
                            Control which methods can receive money, make payments, or do both.
                            Online gateways such as SSLCommerz are add-ons: install one in Modules &
                            Add-ons and it appears here.
                        </p>
                    </div>
                    {canManage && (
                        <CommonButton
                            label="Add Payment Method"
                            leftIcon={<Plus size={16} />}
                            onClick={openCreate}
                        />
                    )}
                </div>
            </div>

            <SettingsCard>
                <DndContext
                    sensors={sensors}
                    collisionDetection={closestCenter}
                    modifiers={[restrictToVerticalAxis]}
                    onDragEnd={handleDragEnd}
                >
                    <div className="overflow-x-auto rounded-lg border border-slate-200">
                        <table className="min-w-full divide-y divide-slate-200 text-sm">
                            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                                <tr>
                                    <th className="w-20 px-4 py-3">Order</th>
                                    <th className="px-4 py-3">Method</th>
                                    <th className="px-4 py-3">Available For</th>
                                    <th className="px-4 py-3">Customer Checkout</th>
                                    <th className="px-4 py-3">Status</th>
                                    <th className="px-4 py-3 text-right">Actions</th>
                                </tr>
                            </thead>
                            <SortableContext
                                items={methodIds}
                                strategy={verticalListSortingStrategy}
                            >
                                <tbody className="divide-y divide-slate-100 bg-white">
                                    {loading ? (
                                        <EmptyRow message="Loading payment methods..." />
                                    ) : methods.length === 0 ? (
                                        <EmptyRow message="No payment methods configured." />
                                    ) : (
                                        methods.map((method) => (
                                            <SortablePaymentMethodRow
                                                key={method.id}
                                                method={method}
                                                canManage={canManage}
                                                ordering={ordering}
                                                onEdit={openEdit}
                                                onDelete={handleDelete}
                                            />
                                        ))
                                    )}
                                </tbody>
                            </SortableContext>
                        </table>
                    </div>
                </DndContext>
            </SettingsCard>

            <PaymentMethodFormModal
                open={formOpen}
                editing={editing}
                form={form}
                errors={errors}
                saving={saving}
                canManage={canManage}
                onChange={setValue}
                onSave={handleSave}
                onClose={closeForm}
            />
            <ConfirmAlertModal
                alertModalContent={confirmModal.alertModalContent}
                handleAlertConfirm={confirmModal.handleAlertConfirm}
                handleAlertClose={confirmModal.handleAlertClose}
            />
        </div>
    );
}

function PaymentMethodFormModal({
    open,
    editing,
    form,
    errors,
    saving,
    canManage,
    onChange,
    onSave,
    onClose,
}) {
    return (
        <AppModal
            openModal={open}
            onClose={(nextOpen) => (nextOpen === false || nextOpen === undefined) && onClose()}
            title={editing ? `Edit ${editing.name}` : "Add Payment Method"}
            subTitle={
                editing?.is_system
                    ? "Update this built-in method's availability, logo, or status."
                    : editing
                      ? "Update this custom method and its availability."
                      : "Add a method with its name, availability, and optional logo."
            }
            maxWidth="sm:max-w-[680px]"
            footer={
                <div className="flex w-full justify-end gap-2">
                    <SecondaryButton
                        label="Cancel"
                        leftSvgIcon={<X size={16} />}
                        onClick={onClose}
                        isDisabled={saving}
                    />
                    <CommonButton
                        label={editing ? "Update Method" : "Add Method"}
                        onClick={onSave}
                        isLoading={saving}
                        loadingText="Saving..."
                        isDisabled={
                            !canManage ||
                            (!editing?.is_system && (!form.name.trim() || !form.direction))
                        }
                    />
                </div>
            }
        >
            <div className="space-y-5 py-1">
                {editing?.is_system ? (
                    <>
                        <div className="rounded-lg border border-violet-100 bg-violet-50/60 p-4">
                            <div className="flex items-center gap-2 font-semibold text-slate-900">
                                <WalletCards size={17} className="text-violet-600" />
                                {editing.name}
                            </div>
                            <p className="mt-1 text-xs leading-5 text-slate-500">
                                The method name is fixed. You can update where it is available, its
                                logo, and status.
                            </p>
                        </div>
                        {editing.gateway ? null : (
                            <DirectionField
                                value={form.direction}
                                error={errors.direction}
                                onChange={(value) => onChange("direction", value)}
                            />
                        )}
                        <CheckoutAvailabilityField
                            checked={form.is_checkout_enabled}
                            direction={form.direction}
                            error={errors.is_checkout_enabled}
                            onChange={(value) => onChange("is_checkout_enabled", value)}
                        />
                        {form.is_checkout_enabled && !editing.gateway && (
                            <CheckoutPaymentFields
                                form={form}
                                errors={errors}
                                onChange={onChange}
                            />
                        )}
                        <LogoField
                            value={form.logo}
                            error={errors.logo}
                            onChange={(value) => onChange("logo", value)}
                        />
                    </>
                ) : (
                    <>
                        <Field label="Method Name" error={errors.name}>
                            <input
                                value={form.name}
                                onChange={(event) => onChange("name", event.target.value)}
                                className={inputClass}
                                placeholder="e.g. PayPal, Stripe, Local Wallet"
                                maxLength={190}
                                autoFocus
                            />
                        </Field>

                        <DirectionField
                            value={form.direction}
                            error={errors.direction}
                            onChange={(value) => onChange("direction", value)}
                        />

                        <CheckoutAvailabilityField
                            checked={form.is_checkout_enabled}
                            direction={form.direction}
                            error={errors.is_checkout_enabled}
                            onChange={(value) => onChange("is_checkout_enabled", value)}
                        />

                        {form.is_checkout_enabled && (
                            <CheckoutPaymentFields
                                form={form}
                                errors={errors}
                                onChange={onChange}
                            />
                        )}

                        <LogoField
                            value={form.logo}
                            error={errors.logo}
                            onChange={(value) => onChange("logo", value)}
                        />
                    </>
                )}

                {editing && (
                    <InputSelect
                        label="Status"
                        value={form.is_active}
                        onChange={(value) => onChange("is_active", value)}
                        options={STATUS_OPTIONS}
                    />
                )}
            </div>
        </AppModal>
    );
}

function DirectionField({ value, error, onChange }) {
    return (
        <Field label="Available For" error={error}>
            <div className="grid gap-3 sm:grid-cols-3">
                {DIRECTION_OPTIONS.map((option) => {
                    const Icon = option.icon;
                    const selected = value === option.value;

                    return (
                        <button
                            type="button"
                            key={option.value}
                            onClick={() => onChange(option.value)}
                            className={`rounded-lg border p-3 text-left transition ${selected ? "border-cPrimary600 bg-cPrimary50 ring-1 ring-cPrimary600" : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"}`}
                        >
                            <Icon
                                size={18}
                                className={selected ? "text-cPrimary600" : "text-slate-500"}
                            />
                            <div className="mt-2 text-sm font-semibold text-slate-900">
                                {option.label}
                            </div>
                            <p className="mt-1 text-xs leading-5 text-slate-500">
                                {option.description}
                            </p>
                        </button>
                    );
                })}
            </div>
        </Field>
    );
}

function CheckoutAvailabilityField({ checked, direction, error, onChange }) {
    const canReceive = direction === "receive" || direction === "both";

    if (!canReceive) {
        return null;
    }

    return (
        <div>
            <label className="flex cursor-pointer items-start gap-3">
                <input
                    type="checkbox"
                    checked={checked}
                    onChange={(event) => onChange(event.target.checked)}
                    className="mt-0.5 size-5 rounded text-cPrimary600"
                />
                <span>
                    <strong className="block text-sm text-slate-900">
                        Show at customer checkout
                    </strong>
                    <span className="mt-1 block text-xs leading-5 text-slate-500">
                        Customers can select this method when placing an order.
                    </span>
                </span>
            </label>
            {error && (
                <span className="mt-1 block text-xs text-red-600">
                    {Array.isArray(error) ? error[0] : error}
                </span>
            )}
        </div>
    );
}

function CheckoutPaymentFields({ form, errors, onChange }) {
    return (
        <div className="space-y-3 rounded-lg bg-slate-50 p-4">
            <Field label="Checkout instructions" error={errors.checkout_instructions}>
                <textarea
                    rows="3"
                    maxLength={2000}
                    value={form.checkout_instructions}
                    onChange={(event) => onChange("checkout_instructions", event.target.value)}
                    placeholder="Account number, payment steps, or information customers need."
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-cPrimary600"
                />
            </Field>
            <CheckoutOption
                checked={form.requires_checkout_reference}
                title="Require transaction/reference number"
                note="The customer must enter a reference before placing the order."
                onChange={(value) => onChange("requires_checkout_reference", value)}
            />
            <CheckoutOption
                checked={form.allows_checkout_proof}
                title="Allow payment proof upload"
                note="The customer may attach an image or PDF for admin verification."
                onChange={(value) => onChange("allows_checkout_proof", value)}
            />
        </div>
    );
}

function CheckoutOption({ checked, title, note, onChange }) {
    return (
        <label className="flex cursor-pointer items-start gap-3">
            <input
                type="checkbox"
                checked={checked}
                onChange={(event) => onChange(event.target.checked)}
                className="mt-0.5 size-4 rounded text-cPrimary600"
            />
            <span>
                <strong className="block text-sm text-slate-900">{title}</strong>
                <span className="mt-0.5 block text-xs leading-5 text-slate-500">{note}</span>
            </span>
        </label>
    );
}

function LogoField({ value, error, onChange }) {
    return (
        <div>
            <div className="max-w-xs">
                <ImagePickerControl
                    label="Payment Method Logo (Optional)"
                    value={value}
                    uploadText="Upload Logo"
                    fileType="image"
                    folderName="payment-methods"
                    onChange={onChange}
                />
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
                Use a square transparent PNG or WebP logo for the best result.
            </p>
            {error && (
                <span className="mt-1 block text-xs text-red-600">
                    {Array.isArray(error) ? error[0] : error}
                </span>
            )}
        </div>
    );
}

function MethodLogo({ method }) {
    return (
        <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white text-slate-400">
            {method.logo ? (
                <img src={method.logo} alt="" className="h-full w-full object-contain p-1" />
            ) : (
                <WalletCards size={18} />
            )}
        </span>
    );
}

function SortablePaymentMethodRow({ method, canManage, ordering, onEdit, onDelete }) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
        id: method.id,
        disabled: !canManage || ordering,
    });
    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.65 : 1,
        position: "relative",
        zIndex: isDragging ? 10 : "auto",
    };
    const shownAtCheckout =
        method.is_active &&
        method.is_checkout_enabled &&
        (!method.gateway || method.gateway.ready);

    return (
        <tr
            ref={setNodeRef}
            style={style}
            className={isDragging ? "bg-blue-50 shadow-lg" : "bg-white"}
        >
            <td className="px-4 py-3">
                <button
                    type="button"
                    title={canManage ? "Drag to reorder" : "You do not have permission to reorder"}
                    disabled={!canManage || ordering}
                    className="inline-flex size-8 touch-none cursor-grab items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400 transition hover:border-cPrimary600 hover:text-cPrimary600 active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-40"
                    {...attributes}
                    {...listeners}
                >
                    <GripVertical size={16} />
                </button>
            </td>
            <td className="px-4 py-3">
                <div className="flex items-center gap-3">
                    <MethodLogo method={method} />
                    <div>
                        <div className="flex items-center gap-2 font-semibold text-slate-950">
                            {method.name}
                            {method.gateway ? (
                                <GatewayBadge gateway={method.gateway} />
                            ) : method.is_system ? (
                                <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700">
                                    Built-in
                                </span>
                            ) : null}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-400">
                            {method.gateway
                                ? "Online payment gateway"
                                : method.is_system
                                  ? "Fixed method"
                                  : "Custom payment method"}
                        </div>
                    </div>
                </div>
            </td>
            <td className="px-4 py-3">
                <DirectionBadge direction={method.direction} />
            </td>
            <td className="px-4 py-3">
                <span
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        shownAtCheckout
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-500"
                    }`}
                >
                    {shownAtCheckout ? "Shown" : "Hidden"}
                </span>
            </td>
            <td className="px-4 py-3">
                <span
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${method.is_active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}
                >
                    {method.is_active ? "Active" : "Inactive"}
                </span>
            </td>
            <td className="px-4 py-3">
                <div className="flex justify-end gap-1">
                    {method.gateway?.installed && method.gateway.settings_path ? (
                        <Link
                            to={`/admin${method.gateway.settings_path}`}
                            className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:border-cPrimary600 hover:text-cPrimary600"
                        >
                            <KeyRound size={14} /> {method.gateway.ready ? "Account" : "Set up"}
                        </Link>
                    ) : null}
                    {canManage && (
                        <IconButton title={`Edit ${method.name}`} onClick={() => onEdit(method)}>
                            <Edit3 size={15} />
                        </IconButton>
                    )}
                    {canManage && !method.is_system && (
                        <IconButton
                            title={`Delete ${method.name}`}
                            danger
                            onClick={() => onDelete(method)}
                        >
                            <Trash2 size={15} />
                        </IconButton>
                    )}
                </div>
            </td>
        </tr>
    );
}

function GatewayBadge({ gateway }) {
    const [label, color] = !gateway.installed
        ? ["Add-on is off", "bg-slate-100 text-slate-600"]
        : !gateway.ready
          ? ["Needs setup", "bg-amber-50 text-amber-700"]
          : gateway.test_mode
            ? ["Test mode", "bg-amber-50 text-amber-700"]
            : ["Connected", "bg-emerald-50 text-emerald-700"];

    return (
        <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${color}`}>{label}</span>
    );
}

function DirectionBadge({ direction }) {
    const option =
        DIRECTION_OPTIONS.find((item) => item.value === direction) || DIRECTION_OPTIONS[2];
    return (
        <span className="inline-flex rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
            {option.label}
        </span>
    );
}

function EmptyRow({ message }) {
    return (
        <tr>
            <td className="px-4 py-10 text-center text-slate-500" colSpan={6}>
                {message}
            </td>
        </tr>
    );
}

function Field({ label, error, children }) {
    return (
        <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-600">{label}</span>
            {children}
            {error && (
                <span className="mt-1 block text-xs text-red-600">
                    {Array.isArray(error) ? error[0] : error}
                </span>
            )}
        </label>
    );
}

function IconButton({ title, onClick, danger = false, children }) {
    return (
        <button
            type="button"
            title={title}
            onClick={onClick}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition ${danger ? "border-red-100 text-red-600 hover:bg-red-50" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}
        >
            {children}
        </button>
    );
}
