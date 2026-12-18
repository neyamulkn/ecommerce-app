import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";

import AuthShell from "../components/AuthShell";
import FormField, { inputClass } from "../components/FormField";
import { customerAccountService } from "../services/customerAccountService";

export default function ResetPassword() {
    const { token } = useParams();
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const [form, setForm] = useState({
        email: searchParams.get("email") || "",
        password: "",
        password_confirmation: "",
    });
    const [errors, setErrors] = useState({});
    const [submitting, setSubmitting] = useState(false);

    const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
    const submit = async (event) => {
        event.preventDefault();
        setSubmitting(true);
        setErrors({});
        try {
            await customerAccountService.resetPassword({ token, ...form });
            navigate("/login?password_reset=1", { replace: true });
        } catch (error) {
            setErrors(
                error.response?.data?.errors || {
                    general: error.response?.data?.message || "Unable to reset your password.",
                }
            );
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <AuthShell
            eyebrow="Secure recovery"
            title="Create a new password"
            description="Choose a strong password you have not used for this account before."
        >
            <form onSubmit={submit} className="space-y-5">
                {errors.general ? (
                    <div className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
                        {errors.general}
                    </div>
                ) : null}
                <FormField label="Email address" error={errors.email} required>
                    <input
                        className={inputClass}
                        type="email"
                        autoComplete="email"
                        value={form.email}
                        onChange={(event) => update("email", event.target.value)}
                        required
                    />
                </FormField>
                <FormField label="New password" error={errors.password} required>
                    <input
                        className={inputClass}
                        type="password"
                        autoComplete="new-password"
                        value={form.password}
                        onChange={(event) => update("password", event.target.value)}
                        required
                    />
                </FormField>
                <FormField label="Confirm new password" required>
                    <input
                        className={inputClass}
                        type="password"
                        autoComplete="new-password"
                        value={form.password_confirmation}
                        onChange={(event) => update("password_confirmation", event.target.value)}
                        required
                    />
                </FormField>
                <button
                    type="submit"
                    disabled={submitting}
                    className="h-11 w-full rounded-xl bg-blue-600 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                    {submitting ? "Resetting..." : "Reset password"}
                </button>
            </form>
            <p className="mt-5 text-center text-sm text-slate-500">
                <Link to="/login" className="font-bold text-blue-600">
                    Back to sign in
                </Link>
            </p>
        </AuthShell>
    );
}
