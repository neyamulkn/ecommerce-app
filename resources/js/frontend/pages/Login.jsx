import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import { toastNotify } from "@backend/utils/toast";

import api from "@frontend/api/axios";
import { clearUserSessionCache } from "@frontend/lib/userSession";

const inputClass =
    "w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-500";

export default function Login() {
    const location = useLocation();
    const navigate = useNavigate();
    const setupToken = new URLSearchParams(location.search).get("setup") || "";

    if (setupToken)
        return (
            <SetPasswordForm
                token={setupToken}
                onComplete={() => navigate("/login", { replace: true })}
            />
        );

    return <CustomerLoginForm navigate={navigate} redirectTo={location.state?.from || "/"} />;
}

function CustomerLoginForm({ navigate, redirectTo }) {
    const [formData, setFormData] = useState({ email: "", password: "" });
    const [errors, setErrors] = useState({});
    const [loading, setLoading] = useState(false);

    const submit = async (event) => {
        event.preventDefault();
        setLoading(true);
        setErrors({});
        try {
            clearUserSessionCache();
            const response = await api.post("/login", formData);
            localStorage.setItem("user_token", response.data.token);
            localStorage.setItem("user", JSON.stringify(response.data.data));
            navigate(redirectTo, { replace: true });
        } catch (error) {
            setErrors(
                error.response?.data?.errors || {
                    general: error.response?.data?.message || "Login failed.",
                }
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <AuthCard
            title="Customer login"
            description="Sign in to access your account, prices and orders."
        >
            <form onSubmit={submit} className="space-y-4">
                {errors.general ? <ErrorText>{errors.general}</ErrorText> : null}
                <Field label="Email" error={firstError(errors.email)}>
                    <input
                        type="email"
                        className={inputClass}
                        value={formData.email}
                        onChange={(event) =>
                            setFormData((current) => ({ ...current, email: event.target.value }))
                        }
                        autoComplete="email"
                        required
                    />
                </Field>
                <Field label="Password" error={firstError(errors.password)}>
                    <input
                        type="password"
                        className={inputClass}
                        value={formData.password}
                        onChange={(event) =>
                            setFormData((current) => ({ ...current, password: event.target.value }))
                        }
                        autoComplete="current-password"
                        required
                    />
                </Field>
                <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
                >
                    {loading ? "Signing in..." : "Login"}
                </button>
                <p className="text-center text-sm text-slate-500">
                    New customer?{" "}
                    <Link to="/register" className="font-semibold text-blue-600">
                        Create an account
                    </Link>
                </p>
            </form>
        </AuthCard>
    );
}

function SetPasswordForm({ token, onComplete }) {
    const [account, setAccount] = useState(null);
    const [formData, setFormData] = useState({ password: "", password_confirmation: "" });
    const [errors, setErrors] = useState({});
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        api.get("/customer-account/setup", { params: { token } })
            .then((response) => setAccount(response.data?.data || null))
            .catch((error) =>
                setErrors(error.response?.data?.errors || { token: "Invalid setup link." })
            )
            .finally(() => setLoading(false));
    }, [token]);

    const submit = async (event) => {
        event.preventDefault();
        setLoading(true);
        setErrors({});
        try {
            const response = await api.post("/customer-account/setup", { token, ...formData });
            toastNotify.success(response.data?.message || "Password set successfully.");
            onComplete();
        } catch (error) {
            setErrors(
                error.response?.data?.errors || {
                    general: error.response?.data?.message || "Unable to set password.",
                }
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <AuthCard
            title="Set your password"
            description={
                account
                    ? `Create a password for ${account.email}.`
                    : "Verify your secure account setup link."
            }
        >
            {loading && !account ? (
                <p className="text-sm text-slate-500">Checking setup link...</p>
            ) : null}
            {!loading && !account ? (
                <ErrorText>
                    {firstError(errors.token) ||
                        "This setup link is invalid or has already been used."}
                </ErrorText>
            ) : null}
            {account ? (
                <form onSubmit={submit} className="space-y-4">
                    {errors.general ? <ErrorText>{errors.general}</ErrorText> : null}
                    <Field label="New password" error={firstError(errors.password)}>
                        <input
                            type="password"
                            className={inputClass}
                            value={formData.password}
                            onChange={(event) =>
                                setFormData((current) => ({
                                    ...current,
                                    password: event.target.value,
                                }))
                            }
                            minLength={8}
                            autoComplete="new-password"
                            required
                        />
                    </Field>
                    <Field
                        label="Confirm password"
                        error={firstError(errors.password_confirmation)}
                    >
                        <input
                            type="password"
                            className={inputClass}
                            value={formData.password_confirmation}
                            onChange={(event) =>
                                setFormData((current) => ({
                                    ...current,
                                    password_confirmation: event.target.value,
                                }))
                            }
                            minLength={8}
                            autoComplete="new-password"
                            required
                        />
                    </Field>
                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
                    >
                        {loading ? "Saving..." : "Set password"}
                    </button>
                </form>
            ) : null}
        </AuthCard>
    );
}

function AuthCard({ title, description, children }) {
    return (
        <div className="mx-auto mt-10 w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h1 className="text-xl font-semibold text-slate-900">{title}</h1>
            <p className="mb-6 mt-1 text-sm text-slate-500">{description}</p>
            {children}
        </div>
    );
}

function Field({ label, error, children }) {
    return (
        <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-slate-700">{label}</span>
            {children}
            {error ? <ErrorText>{error}</ErrorText> : null}
        </label>
    );
}

function ErrorText({ children }) {
    return <p className="mt-1 text-sm text-red-600">{children}</p>;
}

function firstError(error) {
    return Array.isArray(error) ? error[0] : error;
}
