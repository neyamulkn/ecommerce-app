import { Plus } from "lucide-react";
import { memo, useCallback, useEffect, useState } from "react";

import useCan from "@backend/hooks/useCan";
import SupplierFormModal from "@backend/pages/accounts/supplier/SupplierFormModal";
import { supplierService } from "@backend/services/supplierService";
import { toastNotify } from "@backend/utils/toast";

import SearchableSelect from "./SearchableSelect";

function SupplierSelect({ value = "", onChange, className = "", allowCreate = true, ...props }) {
    const can = useCan();
    const [options, setOptions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [open, setOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [errors, setErrors] = useState({});

    const load = useCallback(async () => {
        setLoading(true);
        try {
            setOptions(await supplierService.options());
        } catch {
            setOptions([]);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const createSupplier = async (payload) => {
        setSaving(true);
        setErrors({});
        try {
            const supplier = await supplierService.create(payload);
            await load();
            onChange?.(String(supplier.id), {
                value: String(supplier.id),
                label: supplier.name,
                supplier,
            });
            setOpen(false);
            toastNotify.success("Supplier created successfully.");
        } catch (error) {
            setErrors(Object.fromEntries(Object.entries(error.response?.data?.errors || {}).map(([key, messages]) => [
                key,
                Array.isArray(messages) ? messages[0] : messages,
            ])));
            toastNotify.error(error.response?.data?.message || "Unable to create supplier.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="space-y-2">
            <SearchableSelect
                value={value}
                options={options}
                placeholder={loading ? "Loading suppliers..." : "Select supplier / payee"}
                searchPlaceholder="Search supplier name or code..."
                emptyText="No active suppliers found"
                className={`min-h-10 border-slate-200 px-3 py-2 focus-within:border-cPrimary500 ${className}`}
                onChange={onChange}
                {...props}
            />
            {allowCreate && can("supplier.create") ? (
                <button type="button" className="inline-flex items-center gap-1 text-xs font-semibold text-cPrimary600 hover:text-cPrimary700" onClick={() => setOpen(true)}>
                    <Plus size={13} /> Add New Supplier
                </button>
            ) : null}
            <SupplierFormModal open={open} saving={saving} errors={errors} onClose={() => setOpen(false)} onSubmit={createSupplier} />
        </div>
    );
}

export default memo(SupplierSelect);
