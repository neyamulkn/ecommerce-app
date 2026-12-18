import { Mail } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";

import AuthShell from "../components/AuthShell";
import FormField, { inputClass } from "../components/FormField";
import { customerAccountService } from "../services/customerAccountService";

export default function ForgotPassword() {
    const [email, setEmail] = useState("");
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");
    const [submitting, setSubmitting] = useState(false);

    const submit = async (event) => {
        event.preventDefault();
        setSubmitting(true);
        setError("");
        try {
            const response = await customerAccountService.forgotPassword(email);
            setMessage(response.message);
        } catch (requestError) {
            setError(
                requestError.response?.data?.errors?.email?.[0] ||
                    requestError.response?.data?.message ||
                    "Unable to send the reset link."
            );
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <AuthShell
            eyebrow="Account recovery"
            title="Forgot your password?"
            description="Enter your customer account email and we will send a secure reset link."
        >
            {message ? (
                <div className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
                    {message}
                </div>
            ) : (
                <form onSubmit={submit} className="space-y-5">
                    <FormField label="Email address" error={error ? [error] : null} required>
                        <div className="relative">
                            <Mail className="absolute left-3.5 top-3 text-slate-400" size={18} />
                            <input
                                className={`${inputClass} pl-11`}
                                type="email"
                                autoComplete="email"
                                value={email}
                                onChange={(event) => setEmail(event.target.value)}
                                required
                            />
                        </div>
                    </FormField>
                    <button
                        type="submit"
                        disabled={submitting}
                        className="h-11 w-full rounded-xl bg-blue-600 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60"
                    >
                        {submitting ? "Sending..." : "Send reset link"}
                    </button>
                </form>
            )}
            <p className="mt-5 text-center text-sm text-slate-500">
                <Link to="/login" className="font-bold text-blue-600 hover:text-blue-700">
                    Back to sign in
                </Link>
            </p>
        </AuthShell>
    );
}
