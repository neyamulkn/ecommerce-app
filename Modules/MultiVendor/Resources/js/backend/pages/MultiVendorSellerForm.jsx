import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import PageTitle from "@backend/components/PageTitle";
import FormSection from "@backend/components/forms/FormSection";
import AsyncSearchableSelect from "@backend/components/input/AsyncSearchableSelect";
import CommonInput from "@backend/components/input/CommonInput";
import InputSelect from "@backend/components/input/InputSelect";
import { Button } from "@backend/components/ui/button";
import { useValidatorHook } from "@backend/hooks/useValidatorHook";
import { toastNotify } from "@backend/utils/toast";

import { sellerService } from "../services/sellerService";

const base = "/admin/multi-vendor/sellers";
const defaults = {
    user_id: "",
    display_name: "",
    contact_email: "",
    contact_phone: "",
    status: "active",
    accepts_cod: true,
};

export default function MultiVendorSellerForm() {
    const { id } = useParams();
    const navigate = useNavigate();
    const formRef = useRef(null);
    const [form, setForm] = useState(defaults);
    const [selectedUser, setSelectedUser] = useState(null);
    const [productsCount, setProductsCount] = useState(0);
    const [loading, setLoading] = useState(Boolean(id));
    const [saving, setSaving] = useState(false);
    const [loadError, setLoadError] = useState("");
    const { errors, setErrors, validateAllInputs } = useValidatorHook(formRef, loading);

    useEffect(() => {
        if (!id) return;
        sellerService
            .show(id)
            .then(({ data }) => {
                const seller = data.data;
                setForm({
                    user_id: String(seller.user_id || ""),
                    display_name: seller.display_name || "",
                    contact_email: seller.contact_email || "",
                    contact_phone: seller.contact_phone || "",
                    status: seller.status || "active",
                    accepts_cod: seller.accepts_cod !== false,
                });
                setSelectedUser(seller.user || null);
                setProductsCount(Number(seller.products_count || 0));
            })
            .catch(() => setLoadError("Unable to load this seller."))
            .finally(() => setLoading(false));
    }, [id]);

    const change = (name, value) => setForm((current) => ({ ...current, [name]: value }));
    const save = async (event) => {
        event.preventDefault();
        if (Object.keys(validateAllInputs()).length || !form.user_id) {
            if (!form.user_id) setErrors({ user_id: ["Choose a user or staff account."] });
            return;
        }
        setSaving(true);
        setErrors({});
        try {
            const payload = { ...form, user_id: Number(form.user_id) };
            if (id) await sellerService.update(id, payload);
            else await sellerService.create(payload);
            toastNotify.success(id ? "Seller updated." : "Seller created.");
            navigate(base);
        } catch (requestError) {
            const fieldErrors = requestError.response?.data?.errors || {};
            setErrors(fieldErrors);
            toastNotify.error(
                Object.values(fieldErrors).flat()[0] ||
                    requestError.response?.data?.message ||
                    "Unable to save seller."
            );
        } finally {
            setSaving(false);
        }
    };

    if (loading) return <p className="p-6 text-sm text-slate-500">Loading seller...</p>;
    if (loadError)
        return (
            <p className="p-6 text-sm text-red-700" role="alert">
                {loadError}
            </p>
        );

    return (
        <div className="mx-auto max-w-3xl space-y-5">
            <PageTitle title={id ? "Edit Seller" : "Create Seller"} />
            <div>
                <h1 className="text-2xl font-bold text-slate-900">
                    {id ? "Edit seller" : "Add seller"}
                </h1>
                <p className="mt-1 text-sm text-slate-500">
                    Link an existing account; business details stay in this seller profile.
                </p>
            </div>
            <form ref={formRef} onSubmit={save} noValidate className="space-y-5">
                <FormSection title="Seller profile">
                    <div className="space-y-4">
                        <div>
                            <label className="mb-1.5 block text-sm font-medium text-slate-700">
                                User or staff account <span className="text-red-600">*</span>
                            </label>
                            <AsyncSearchableSelect
                                endpoint="/multi-vendor/sellers/user-options"
                                value={form.user_id}
                                valueKey="id"
                                labelKey="name"
                                descriptionKey="email"
                                selectedParam="selected_id"
                                initialOptions={
                                    selectedUser
                                        ? [
                                              {
                                                  value: selectedUser.id,
                                                  label: selectedUser.name,
                                                  description: selectedUser.email,
                                              },
                                          ]
                                        : []
                                }
                                placeholder="Search an account"
                                searchPlaceholder="Search name or email..."
                                emptyText="No available accounts found"
                                limit={20}
                                disabled={productsCount > 0}
                                onChange={(value, option) => {
                                    change("user_id", value);
                                    setSelectedUser(option?.raw || null);
                                    setErrors((current) => ({ ...current, user_id: undefined }));
                                }}
                            />
                            {errors.user_id?.[0] ? (
                                <p role="alert" className="mt-1 text-xs text-red-600">
                                    {errors.user_id[0]}
                                </p>
                            ) : null}
                            {productsCount > 0 ? (
                                <p className="mt-1 text-xs text-slate-500">
                                    Reassign this seller’s products before changing the linked
                                    account.
                                </p>
                            ) : null}
                        </div>
                        <CommonInput
                            name="display_name"
                            label="Seller / shop name"
                            required
                            value={form.display_name}
                            onChange={(event) => change("display_name", event.target.value)}
                            error={Boolean(errors.display_name?.[0])}
                            errorMessage={errors.display_name?.[0]}
                            placeholder="e.g. Fashion House"
                        />
                        <div className="grid gap-4 sm:grid-cols-2">
                            <CommonInput
                                name="contact_email"
                                type="email"
                                label="Business email"
                                value={form.contact_email}
                                onChange={(event) => change("contact_email", event.target.value)}
                                error={Boolean(errors.contact_email?.[0])}
                                errorMessage={errors.contact_email?.[0]}
                            />
                            <CommonInput
                                name="contact_phone"
                                label="Business phone"
                                value={form.contact_phone}
                                onChange={(event) => change("contact_phone", event.target.value)}
                                error={Boolean(errors.contact_phone?.[0])}
                                errorMessage={errors.contact_phone?.[0]}
                            />
                        </div>
                        <InputSelect
                            name="status"
                            label="Status"
                            value={form.status}
                            options={[
                                { value: "active", label: "Active" },
                                { value: "pending", label: "Pending approval" },
                                { value: "inactive", label: "Inactive" },
                            ]}
                            onChange={(value) => change("status", value)}
                        />
                        <label className="flex items-start gap-3 rounded-lg bg-slate-50 p-4">
                            <input
                                type="checkbox"
                                checked={form.accepts_cod}
                                onChange={(event) => change("accepts_cod", event.target.checked)}
                                className="mt-0.5 size-5 rounded text-blue-600"
                            />
                            <span>
                                <strong className="block text-sm font-semibold text-slate-900">
                                    Cash on delivery
                                </strong>
                                <span className="mt-0.5 block text-xs text-slate-500">
                                    Customers can pay for this seller&apos;s products at the door.
                                </span>
                            </span>
                        </label>
                    </div>
                </FormSection>
                <div className="flex justify-end gap-2">
                    <Button variant="outline" asChild>
                        <Link to={base}>Cancel</Link>
                    </Button>
                    <Button type="submit" disabled={saving}>
                        {saving ? "Saving..." : "Save seller"}
                    </Button>
                </div>
            </form>
        </div>
    );
}
