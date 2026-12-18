import { CheckCircle2, KeyRound, MonitorSmartphone, ShieldCheck, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";

import { useOptionalFrontendSettings } from "@frontend/context/FrontendSettingsContext";
import { formatDateTime } from "@frontend/utils/frontendDateTimeFormat";

import FormField, { inputClass } from "../components/FormField";
import { customerAccountService } from "../services/customerAccountService";

export default function Security() {
    const frontendSettings = useOptionalFrontendSettings();
    const passwordLoginEnabled =
        frontendSettings?.settings?.customer_portal?.authentication?.password_login_enabled !==
        false;
    const [form, setForm] = useState({
        current_password: "",
        password: "",
        password_confirmation: "",
    });
    const [errors, setErrors] = useState({});
    const [message, setMessage] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [sessions, setSessions] = useState([]);
    const [sessionsLoading, setSessionsLoading] = useState(true);
    const [sessionError, setSessionError] = useState("");

    const loadSessions = async () => {
        try {
            setSessions(await customerAccountService.getSessions());
        } catch {
            setSessionError("Unable to load signed-in sessions.");
        } finally {
            setSessionsLoading(false);
        }
    };

    useEffect(() => {
        loadSessions();
    }, []);

    const submit = async (event) => {
        event.preventDefault();
        setSubmitting(true);
        setErrors({});
        setMessage("");
        try {
            const response = await customerAccountService.updatePassword(form);
            setMessage(response.message || "Password updated successfully.");
            setForm({ current_password: "", password: "", password_confirmation: "" });
        } catch (error) {
            setErrors(
                error.response?.data?.errors || {
                    general: error.response?.data?.message || "Unable to update your password.",
                }
            );
        } finally {
            setSubmitting(false);
        }
    };

    const revokeSession = async (tokenId) => {
        try {
            await customerAccountService.revokeSession(tokenId);
            setSessions((current) => current.filter((session) => session.id !== tokenId));
        } catch {
            setSessionError("Unable to sign out that session.");
        }
    };

    const revokeOtherSessions = async () => {
        try {
            await customerAccountService.revokeOtherSessions();
            setSessions((current) => current.filter((session) => session.current));
        } catch {
            setSessionError("Unable to sign out other sessions.");
        }
    };

    return (
        <div className="space-y-6">
            <p className="text-sm text-slate-500">Review your login security and active sessions.</p>
            {passwordLoginEnabled ? (
                <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
                    <form
                        onSubmit={submit}
                        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
                    >
                        <div className="mb-6 flex items-center gap-3">
                            <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-blue-700">
                                <KeyRound size={19} />
                            </span>
                            <div>
                                <h3 className="text-lg font-bold text-slate-900">Change password</h3>
                                <p className="text-sm text-slate-500">
                                    Other signed-in devices will be logged out.
                                </p>
                            </div>
                        </div>
                        {message ? (
                            <div className="mb-5 flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">
                                <CheckCircle2 size={18} />
                                {message}
                            </div>
                        ) : null}
                        {errors.general ? (
                            <div className="mb-5 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
                                {errors.general}
                            </div>
                        ) : null}
                        <div className="space-y-5">
                            <FormField
                                label="Current password"
                                error={errors.current_password}
                                required
                            >
                                <input
                                    className={inputClass}
                                    type="password"
                                    value={form.current_password}
                                    onChange={(event) =>
                                        setForm({ ...form, current_password: event.target.value })
                                    }
                                    autoComplete="current-password"
                                    required
                                />
                            </FormField>
                            <FormField label="New password" error={errors.password} required>
                                <input
                                    className={inputClass}
                                    type="password"
                                    value={form.password}
                                    onChange={(event) =>
                                        setForm({ ...form, password: event.target.value })
                                    }
                                    autoComplete="new-password"
                                    required
                                />
                            </FormField>
                            <FormField label="Confirm new password" required>
                                <input
                                    className={inputClass}
                                    type="password"
                                    value={form.password_confirmation}
                                    onChange={(event) =>
                                        setForm({
                                            ...form,
                                            password_confirmation: event.target.value,
                                        })
                                    }
                                    autoComplete="new-password"
                                    required
                                />
                            </FormField>
                        </div>
                        <button
                            type="submit"
                            disabled={submitting}
                            className="mt-6 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60"
                        >
                            {submitting ? "Updating..." : "Update password"}
                        </button>
                    </form>
                    <aside className="h-fit rounded-2xl border border-blue-100 bg-blue-50 p-5">
                        <ShieldCheck className="text-blue-700" size={24} />
                        <h3 className="mt-4 font-bold text-slate-900">Password guidance</h3>
                        <ul className="mt-3 space-y-2 text-sm leading-6 text-slate-600">
                            <li>Use at least 8 characters.</li>
                            <li>Avoid names and common phrases.</li>
                            <li>Do not reuse your admin or email password.</li>
                        </ul>
                    </aside>
                </div>
            ) : (
                <div className="rounded-2xl border border-blue-100 bg-blue-50 p-5 text-sm text-blue-800">
                    Password login is disabled for customer accounts. Use a one-time code or an
                    available social login provider.
                </div>
            )}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <span className="grid h-10 w-10 place-items-center rounded-xl bg-slate-100 text-slate-700">
                            <MonitorSmartphone size={19} />
                        </span>
                        <div>
                            <h3 className="text-lg font-bold text-slate-900">Signed-in sessions</h3>
                            <p className="text-sm text-slate-500">
                                Review and remove access from other browsers or devices.
                            </p>
                        </div>
                    </div>
                    {sessions.filter((session) => !session.current).length > 0 ? (
                        <button
                            type="button"
                            onClick={revokeOtherSessions}
                            className="rounded-lg border border-rose-200 px-3 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50"
                        >
                            Sign out other sessions
                        </button>
                    ) : null}
                </div>
                <div className="mt-5 divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {sessionError ? (
                        <p className="p-4 text-sm text-rose-600">{sessionError}</p>
                    ) : null}
                    {sessionsLoading ? (
                        <p className="p-4 text-sm text-slate-500">Loading sessions...</p>
                    ) : sessions.length === 0 ? (
                        <p className="p-4 text-sm text-slate-500">No active sessions found.</p>
                    ) : (
                        sessions.map((session) => (
                            <div
                                key={session.id}
                                className="flex items-center justify-between gap-4 p-4"
                            >
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                        <p className="truncate text-sm font-semibold text-slate-800">
                                            {session.name || "Customer portal"}
                                        </p>
                                        {session.current ? (
                                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700">
                                                Current
                                            </span>
                                        ) : null}
                                    </div>
                                    <p className="mt-1 text-xs text-slate-500">
                                        Last active{" "}
                                        {formatSessionDate(
                                            session.last_used_at || session.created_at
                                        )}
                                    </p>
                                </div>
                                {!session.current ? (
                                    <button
                                        type="button"
                                        onClick={() => revokeSession(session.id)}
                                        className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                        title="Sign out this session"
                                    >
                                        <Trash2 size={18} />
                                    </button>
                                ) : null}
                            </div>
                        ))
                    )}
                </div>
            </section>
        </div>
    );
}

function formatSessionDate(value) {
    if (!value) return "recently";

    return formatDateTime(value);
}
