import { CheckCircle2, Clock3, FileText, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import api from "@frontend/api/axios";
import { hasUserSession } from "@frontend/lib/userSession";

const inputClass =
    "min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
const emptyForm = {
    company_name: "",
    business_type: "",
    company_registration_no: "",
    trade_license_no: "",
    tax_no: "",
    website: "",
    country: "",
    state: "",
    city: "",
    address: "",
    expected_monthly_purchase: "",
    business_details: "",
};

export default function WholesaleApplicationPage() {
    const navigate = useNavigate();
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [errors, setErrors] = useState({});
    const [documents, setDocuments] = useState([]);
    const [form, setForm] = useState(emptyForm);

    useEffect(() => {
        if (!hasUserSession()) {
            navigate("/login", {
                replace: true,
                state: { from: "/wholesale/apply" },
            });
            return;
        }

        api.get("/ecommerce-b2b-wholesale/application")
            .then((response) => {
                const payload = response.data?.data || {};
                setData(payload);
                setForm(fromPayload(payload));
            })
            .catch((error) =>
                setErrors({
                    general: error.response?.data?.message || "Unable to load the application.",
                })
            )
            .finally(() => setLoading(false));
    }, [navigate]);

    const update = (field, value) => {
        setForm((current) => ({ ...current, [field]: value }));
        setErrors((current) => ({ ...current, [field]: "" }));
    };

    const submit = async (event) => {
        event.preventDefault();
        setSaving(true);
        setErrors({});
        const payload = new FormData();
        Object.entries(form).forEach(([key, value]) => {
            if (value !== "" && value !== null) payload.append(key, value);
        });
        documents.forEach((file, index) => {
            payload.append(`documents[${index}]`, file);
            payload.append(`document_types[${index}]`, "business_document");
        });

        try {
            const response = await api.post("/ecommerce-b2b-wholesale/application", payload);
            setData((current) => ({ ...current, application: response.data?.data }));
            window.scrollTo({ top: 0, behavior: "smooth" });
        } catch (error) {
            setErrors(
                error.response?.data?.errors || {
                    general: error.response?.data?.message || "Unable to submit the application.",
                }
            );
        } finally {
            setSaving(false);
        }
    };

    const withdraw = async () => {
        if (!data.application || !window.confirm("Withdraw this wholesale application?")) return;
        setSaving(true);
        try {
            const response = await api.post(
                `/ecommerce-b2b-wholesale/application/${data.application.id}/withdraw`
            );
            setData((current) => ({ ...current, application: response.data?.data }));
        } catch (error) {
            setErrors({
                general: error.response?.data?.message || "Unable to withdraw the application.",
            });
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="mx-auto flex min-h-[50vh] max-w-5xl items-center justify-center px-4 text-sm text-slate-500">
                Loading wholesale account...
            </div>
        );
    }
    if (errors.general && !data) {
        return (
            <Message title="Wholesale application unavailable" text={firstError(errors.general)} />
        );
    }
    if (!data?.settings?.enabled) {
        return (
            <Message
                title="Wholesale applications are currently closed"
                text="Please contact the store if you need business pricing."
            />
        );
    }
    if (data.profile?.status === "active") {
        return (
            <Message
                icon={CheckCircle2}
                title="Your wholesale account is active"
                text={
                    data.profile.group
                        ? `You are approved in the ${data.profile.group} customer group.`
                        : "Wholesale pricing is available for your account."
                }
                success
            />
        );
    }
    if (
        data.application &&
        ["pending", "in_review", "approved"].includes(data.application.status)
    ) {
        return (
            <ApplicationStatus
                application={data.application}
                saving={saving}
                onWithdraw={withdraw}
            />
        );
    }

    return (
        <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:py-12">
            <div className="mb-6">
                <p className="text-sm font-semibold text-blue-600">Business account</p>
                <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
                    Apply for wholesale access
                </h1>
                <p className="mt-2 max-w-2xl text-sm text-slate-500">
                    Tell us about your business. Approval gives your existing customer account
                    access to eligible wholesale prices.
                </p>
            </div>

            <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[1fr_290px]">
                <div className="space-y-6">
                    {errors.general ? <ErrorText>{firstError(errors.general)}</ErrorText> : null}
                    {errors.application ? (
                        <ErrorText>{firstError(errors.application)}</ErrorText>
                    ) : null}
                    {data.application?.status === "information_required" ? (
                        <div className="rounded-xl border border-orange-200 bg-orange-50 p-4">
                            <p className="font-semibold text-orange-800">
                                Please update and resubmit your application
                            </p>
                            {data.application.review_note ? (
                                <p className="mt-1 text-sm text-orange-700">
                                    {data.application.review_note}
                                </p>
                            ) : null}
                        </div>
                    ) : null}

                    <Card title="Business information">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Field
                                label="Company or shop name"
                                required
                                error={firstError(errors.company_name)}
                            >
                                <input
                                    className={inputClass}
                                    value={form.company_name}
                                    onChange={(event) => update("company_name", event.target.value)}
                                    required
                                />
                            </Field>
                            <Field
                                label="Business type"
                                required
                                error={firstError(errors.business_type)}
                            >
                                <select
                                    className={inputClass}
                                    value={form.business_type}
                                    onChange={(event) =>
                                        update("business_type", event.target.value)
                                    }
                                    required
                                >
                                    <option value="">Select business type</option>
                                    {data.business_types?.map((type) => (
                                        <option key={type.value} value={type.value}>
                                            {type.label}
                                        </option>
                                    ))}
                                </select>
                            </Field>
                            <TextInput
                                label="Company registration no."
                                field="company_registration_no"
                                form={form}
                                errors={errors}
                                update={update}
                            />
                            <TextInput
                                label="Trade license no."
                                field="trade_license_no"
                                form={form}
                                errors={errors}
                                update={update}
                            />
                            <TextInput
                                label="Tax / VAT no."
                                field="tax_no"
                                form={form}
                                errors={errors}
                                update={update}
                            />
                            <Field label="Website" error={firstError(errors.website)}>
                                <input
                                    type="url"
                                    className={inputClass}
                                    value={form.website}
                                    onChange={(event) => update("website", event.target.value)}
                                    placeholder="https://"
                                />
                            </Field>
                            <Field
                                label="Expected monthly purchase"
                                error={firstError(errors.expected_monthly_purchase)}
                            >
                                <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    className={inputClass}
                                    value={form.expected_monthly_purchase}
                                    onChange={(event) =>
                                        update("expected_monthly_purchase", event.target.value)
                                    }
                                />
                            </Field>
                        </div>
                    </Card>

                    <Card title="Business address">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <TextInput
                                label="Country"
                                field="country"
                                form={form}
                                errors={errors}
                                update={update}
                                required
                            />
                            <TextInput
                                label="State / Region"
                                field="state"
                                form={form}
                                errors={errors}
                                update={update}
                            />
                            <TextInput
                                label="City"
                                field="city"
                                form={form}
                                errors={errors}
                                update={update}
                                required
                            />
                            <Field
                                label="Address"
                                required
                                error={firstError(errors.address)}
                                className="sm:col-span-2"
                            >
                                <textarea
                                    rows={3}
                                    className={`${inputClass} py-2.5`}
                                    value={form.address}
                                    onChange={(event) => update("address", event.target.value)}
                                    required
                                />
                            </Field>
                        </div>
                    </Card>

                    <Card title="About your purchasing needs">
                        <Field
                            label="What products do you sell or plan to purchase?"
                            required
                            error={firstError(errors.business_details)}
                        >
                            <textarea
                                rows={4}
                                className={`${inputClass} py-2.5`}
                                value={form.business_details}
                                onChange={(event) => update("business_details", event.target.value)}
                                required
                            />
                        </Field>
                        <Field
                            label={`Business documents${data.settings.require_documents ? "" : " (optional)"}`}
                            required={
                                data.settings.require_documents &&
                                !data.application?.documents?.length
                            }
                            error={firstError(errors.documents)}
                        >
                            <input
                                type="file"
                                multiple
                                accept=".pdf,.jpg,.jpeg,.png"
                                className={`${inputClass} mt-1 py-2`}
                                onChange={(event) =>
                                    setDocuments(Array.from(event.target.files || []).slice(0, 5))
                                }
                                required={
                                    data.settings.require_documents &&
                                    !data.application?.documents?.length
                                }
                            />
                            <p className="mt-1 text-xs text-slate-500">
                                PDF, JPG or PNG. Up to 5 files, 10 MB each.
                            </p>
                        </Field>
                    </Card>

                    <button
                        type="submit"
                        disabled={saving}
                        className="min-h-11 w-full rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white disabled:opacity-60 sm:w-auto"
                    >
                        {saving ? "Submitting..." : "Submit application"}
                    </button>
                </div>

                <aside className="h-fit rounded-xl border border-blue-100 bg-blue-50 p-5">
                    <ShieldCheck className="text-blue-600" size={24} />
                    <h2 className="mt-3 font-semibold text-slate-900">What happens next?</h2>
                    <ol className="mt-3 space-y-3 text-sm text-slate-600">
                        <li>1. Our team reviews your business details.</li>
                        <li>2. We may ask for more information.</li>
                        <li>3. Approval activates wholesale pricing on this account.</li>
                    </ol>
                    <p className="mt-4 border-t border-blue-100 pt-4 text-xs text-slate-500">
                        Signed in as {data.customer?.email || data.customer?.phone}
                    </p>
                </aside>
            </form>
        </div>
    );
}

function fromPayload(data) {
    const source =
        data.application &&
        ["information_required", "rejected", "withdrawn"].includes(data.application.status)
            ? data.application
            : data.customer || {};
    return Object.fromEntries(
        Object.keys(emptyForm).map((key) => [key, String(source[key] ?? "")])
    );
}

function ApplicationStatus({ application, saving, onWithdraw }) {
    const needsInfo = application.status === "information_required";
    const approved = application.status === "approved";
    return (
        <div className="mx-auto max-w-2xl px-4 py-16">
            <div
                className={`rounded-xl border p-6 ${needsInfo ? "border-orange-200 bg-orange-50" : approved ? "border-emerald-100 bg-emerald-50" : "border-blue-100 bg-blue-50"}`}
            >
                {approved ? (
                    <CheckCircle2 className="text-emerald-600" />
                ) : (
                    <Clock3 className={needsInfo ? "text-orange-600" : "text-blue-600"} />
                )}
                <h1 className="mt-3 text-xl font-semibold">
                    {needsInfo
                        ? "More information is required"
                        : approved
                          ? "Application approved"
                          : "Application received"}
                </h1>
                <p className="mt-2 text-sm text-slate-600">
                    Reference: {application.application_number}
                </p>
                {application.review_note ? (
                    <p className="mt-4 rounded-lg bg-white/70 p-3 text-sm">
                        {application.review_note}
                    </p>
                ) : null}
                <p className="mt-4 text-sm capitalize text-slate-500">
                    Status: {application.status.replaceAll("_", " ")}
                </p>
                {["pending", "in_review"].includes(application.status) ? (
                    <button
                        type="button"
                        disabled={saving}
                        onClick={onWithdraw}
                        className="mt-5 text-sm font-semibold text-red-600 disabled:opacity-60"
                    >
                        Withdraw application
                    </button>
                ) : null}
            </div>
        </div>
    );
}

function Message({ icon: Icon = FileText, title, text, success = false }) {
    return (
        <div className="mx-auto max-w-2xl px-4 py-16">
            <div
                className={`rounded-xl border p-6 ${success ? "border-emerald-100 bg-emerald-50" : "border-slate-200 bg-white"}`}
            >
                <Icon className={success ? "text-emerald-600" : "text-slate-400"} />
                <h1 className="mt-3 text-xl font-semibold">{title}</h1>
                <p className="mt-2 text-sm text-slate-500">{text}</p>
                <Link to="/" className="mt-5 inline-block text-sm font-semibold text-blue-600">
                    Return to store
                </Link>
            </div>
        </div>
    );
}

function TextInput({ label, field, form, errors, update, required = false }) {
    return (
        <Field label={label} required={required} error={firstError(errors[field])}>
            <input
                className={inputClass}
                value={form[field]}
                onChange={(event) => update(field, event.target.value)}
                required={required}
            />
        </Field>
    );
}

function Card({ title, children }) {
    return (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-4 font-semibold text-slate-900">{title}</h2>
            <div className="space-y-4">{children}</div>
        </section>
    );
}

function Field({ label, required = false, error, className = "", children }) {
    return (
        <label className={`block ${className}`}>
            <span className="mb-1.5 block text-sm font-semibold text-slate-700">
                {label}
                {required ? <span className="text-red-500"> *</span> : null}
            </span>
            {children}
            {error ? <ErrorText>{error}</ErrorText> : null}
        </label>
    );
}

function ErrorText({ children }) {
    return <p className="mt-1 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{children}</p>;
}

function firstError(value) {
    return Array.isArray(value) ? value[0] : value;
}
