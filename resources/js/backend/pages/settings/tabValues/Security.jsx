import {
    AlertTriangle, CheckCircle2, Eye, EyeOff,
    Globe, KeyRound, Laptop2, Lock, LogOut,
    RefreshCcw, Save, Shield, ShieldAlert, ShieldCheck,
    ShieldOff, Smartphone, Trash2, Users,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import api from "@backend/api/axios";
import { Button } from "@backend/components/ui/button";
import { toastNotify } from "@backend/utils/toast";

import { SettingsCard, SettingsTabs, SettingsTabsContent } from "../components";

/* ── shared styles matching existing tabs ── */
const inputClass = "h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-slate-400 focus:ring-2 focus:ring-slate-100 dark:border-cDarkCharcoal dark:bg-cDarkView dark:text-white";
const selectClass = `${inputClass} cursor-pointer appearance-none`;
const labelClass  = "text-xs font-semibold uppercase tracking-wide text-slate-500";
const cardClass   = "rounded-lg border border-slate-200 bg-white p-5 shadow-sm dark:border-cDarkCharcoal dark:bg-cDarkView";

/* ── sub-tabs ── */
const SECURITY_TABS = [
    { value: "authentication", label: "Authentication", icon: KeyRound,     description: "2FA, login limits"      },
    { value: "password",       label: "Password Policy",icon: Lock,          description: "Strength & expiry"      },
    { value: "sessions",       label: "Sessions",       icon: Laptop2,       description: "Lifetime & active"      },
    { value: "access",         label: "Access Control", icon: Globe,         description: "IP & country rules"     },
    { value: "audit",          label: "Audit & Alerts", icon: ShieldAlert,   description: "Logging & notifications"},
];

/* ── default state ── */
const DEFAULTS = {
    authentication: {
        two_factor_required:    false,
        two_factor_method:      "totp",
        max_login_attempts:     5,
        lockout_duration:       15,
        captcha_enabled:        false,
        captcha_provider:       "recaptcha_v3",
        captcha_site_key:       "",
        captcha_secret_key:     "",
        remember_me_enabled:    true,
        remember_me_days:       30,
    },
    password: {
        min_length:             8,
        max_length:             128,
        require_uppercase:      true,
        require_lowercase:      true,
        require_numbers:        true,
        require_symbols:        false,
        disallow_common:        true,
        password_expiry_days:   0,
        password_history_count: 5,
        force_reset_on_first_login: true,
    },
    sessions: {
        session_lifetime:        120,
        idle_timeout:            30,
        single_session:          false,
        force_relogin_on_ip_change: false,
        max_concurrent_sessions: 3,
    },
    access: {
        ip_whitelist_enabled:   false,
        ip_whitelist:           "",
        ip_blacklist_enabled:   false,
        ip_blacklist:           "",
        country_restriction:    "none",
        allowed_countries:      [],
        blocked_countries:      [],
    },
    audit: {
        activity_logging:       true,
        log_retention_days:     90,
        log_failed_logins:      true,
        log_password_changes:   true,
        log_permission_changes: true,
        alert_on_failed_logins: true,
        alert_threshold:        3,
        alert_email:            "",
        slack_security_alerts:  false,
        slack_webhook:          "",
    },
};

/* ── mock active sessions ── */
const activeSessions = [
    { id: "s1", user: "Salma Begum",   role: "Finance Manager", device: "Chrome · Windows",       ip: "103.82.14.211",  location: "Dhaka, BD",    started: "Today 09:42",    current: false },
    { id: "s2", user: "Admin",         role: "Super Admin",     device: "Chrome · Windows",       ip: "27.147.162.88",  location: "Dhaka, BD",    started: "Today 08:30",    current: true  },
    { id: "s3", user: "Karim Hossain", role: "Order Manager",   device: "Firefox · Windows",      ip: "103.82.14.198",  location: "Dhaka, BD",    started: "Today 09:10",    current: false },
    { id: "s4", user: "Nusrat Jahan",  role: "Agent Manager",   device: "Safari · macOS",         ip: "45.112.89.3",    location: "Chittagong, BD",started: "Today 10:22",   current: false },
    { id: "s5", user: "Omar Faruk",    role: "Sales Staff",     device: "Chrome · Android",       ip: "122.173.42.19",  location: "Dhaka, BD",    started: "Yesterday 18:44",current: false },
];

/* ── helpers ── */
function Toggle({ checked, onChange, disabled = false }) {
    return (
        <button
            type="button"
            disabled={disabled}
            onClick={() => onChange(!checked)}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${checked ? "bg-cPrimary600" : "bg-slate-200 dark:bg-slate-700"}`}
        >
            <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-lg ring-0 transition-transform ${checked ? "translate-x-5" : "translate-x-0"}`} />
        </button>
    );
}

function Field({ label, hint, children, inline = false }) {
    return (
        <div className={`flex ${inline ? "items-center justify-between gap-4" : "flex-col gap-1.5"}`}>
            <div className="min-w-0">
                <p className={labelClass}>{label}</p>
                {hint && <p className="mt-0.5 text-xs text-slate-400">{hint}</p>}
            </div>
            <div className={inline ? "shrink-0" : ""}>{children}</div>
        </div>
    );
}

function RequirementBadge({ met, label }) {
    return (
        <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition ${met ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-slate-200 bg-slate-50 text-slate-500"}`}>
            {met ? <CheckCircle2 size={11} /> : <span className="h-2.5 w-2.5 rounded-full border border-slate-300" />}
            {label}
        </span>
    );
}

/* ── sub-tab panels ── */
function AuthenticationTab({ settings, update }) {
    const [showCaptchaKeys, setShowCaptchaKeys] = useState(false);
    return (
        <div className="space-y-5">
            <SettingsCard title="Two-Factor Authentication">
                <Field label="Require 2FA for all admin users" hint="Users without 2FA set up will be redirected to enrol on next login." inline>
                    <Toggle checked={settings.two_factor_required} onChange={v => update("authentication.two_factor_required", v)} />
                </Field>
                {settings.two_factor_required && (
                    <Field label="Default 2FA method">
                        <select value={settings.two_factor_method} onChange={e => update("authentication.two_factor_method", e.target.value)} className={selectClass}>
                            <option value="totp">Authenticator app (TOTP)</option>
                            <option value="email">Email OTP</option>
                            <option value="sms">SMS OTP</option>
                        </select>
                    </Field>
                )}
            </SettingsCard>

            <SettingsCard title="Login Attempt Limits">
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Max failed login attempts" hint="Account locks after this many failures.">
                        <input type="number" min={1} max={20} value={settings.max_login_attempts}
                            onChange={e => update("authentication.max_login_attempts", Number(e.target.value))} className={inputClass} />
                    </Field>
                    <Field label="Lockout duration (minutes)" hint="How long the account remains locked.">
                        <input type="number" min={1} max={1440} value={settings.lockout_duration}
                            onChange={e => update("authentication.lockout_duration", Number(e.target.value))} className={inputClass} />
                    </Field>
                </div>
                <div className="flex items-center gap-2 rounded-lg bg-amber-50 px-4 py-3 text-xs text-amber-800 dark:bg-amber-950/20 dark:text-amber-300">
                    <AlertTriangle size={14} className="shrink-0" />
                    <span>Currently <strong>0</strong> locked accounts. <button type="button" className="underline hover:no-underline">View in Users →</button></span>
                </div>
            </SettingsCard>

            <SettingsCard title="CAPTCHA">
                <Field label="Enable CAPTCHA on login page" hint="Adds bot protection to the admin login form." inline>
                    <Toggle checked={settings.captcha_enabled} onChange={v => update("authentication.captcha_enabled", v)} />
                </Field>
                {settings.captcha_enabled && (
                    <>
                        <Field label="CAPTCHA provider">
                            <select value={settings.captcha_provider} onChange={e => update("authentication.captcha_provider", e.target.value)} className={selectClass}>
                                <option value="recaptcha_v3">Google reCAPTCHA v3</option>
                                <option value="recaptcha_v2">Google reCAPTCHA v2</option>
                                <option value="hcaptcha">hCaptcha</option>
                                <option value="cloudflare_turnstile">Cloudflare Turnstile</option>
                            </select>
                        </Field>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div>
                                <label className={`${labelClass} mb-1.5 block`}>Site key</label>
                                <input type="text" value={settings.captcha_site_key} onChange={e => update("authentication.captcha_site_key", e.target.value)} placeholder="6Ldxxxxxx…" className={inputClass} />
                            </div>
                            <div>
                                <label className={`${labelClass} mb-1.5 block`}>Secret key</label>
                                <div className="relative">
                                    <input type={showCaptchaKeys ? "text" : "password"} value={settings.captcha_secret_key} onChange={e => update("authentication.captcha_secret_key", e.target.value)} placeholder="6Ldxxxxxx…" className={`${inputClass} pr-9`} />
                                    <button type="button" onClick={() => setShowCaptchaKeys(v => !v)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700">
                                        {showCaptchaKeys ? <EyeOff size={15} /> : <Eye size={15} />}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </>
                )}
            </SettingsCard>

            <SettingsCard title="Remember Me">
                <Field label="Allow &quot;Remember Me&quot; on login" hint="Persists the session across browser restarts." inline>
                    <Toggle checked={settings.remember_me_enabled} onChange={v => update("authentication.remember_me_enabled", v)} />
                </Field>
                {settings.remember_me_enabled && (
                    <Field label="Remember me duration (days)" hint="Session is kept alive for this many days.">
                        <input type="number" min={1} max={365} value={settings.remember_me_days}
                            onChange={e => update("authentication.remember_me_days", Number(e.target.value))} className={`${inputClass} max-w-36`} />
                    </Field>
                )}
            </SettingsCard>
        </div>
    );
}

function PasswordTab({ settings, update }) {
    const preview = {
        length:    settings.min_length >= 8,
        uppercase: settings.require_uppercase,
        lowercase: settings.require_lowercase,
        numbers:   settings.require_numbers,
        symbols:   settings.require_symbols,
    };
    return (
        <div className="space-y-5">
            <SettingsCard title="Password Strength Requirements">
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Minimum length" hint="Recommended: 8 or more characters.">
                        <input type="number" min={6} max={64} value={settings.min_length}
                            onChange={e => update("password.min_length", Number(e.target.value))} className={inputClass} />
                    </Field>
                    <Field label="Maximum length" hint="Prevents extremely long passwords.">
                        <input type="number" min={20} max={256} value={settings.max_length}
                            onChange={e => update("password.max_length", Number(e.target.value))} className={inputClass} />
                    </Field>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                    {[
                        ["require_uppercase",  "Uppercase letters (A–Z)"],
                        ["require_lowercase",  "Lowercase letters (a–z)"],
                        ["require_numbers",    "Numbers (0–9)"],
                        ["require_symbols",    "Special characters (!@#$…)"],
                        ["disallow_common",    "Block common passwords"],
                    ].map(([key, label]) => (
                        <Field key={key} label={label} inline>
                            <Toggle checked={settings[key]} onChange={v => update(`password.${key}`, v)} />
                        </Field>
                    ))}
                </div>
                {/* live preview */}
                <div>
                    <p className={`${labelClass} mb-2`}>Current policy preview</p>
                    <div className="flex flex-wrap gap-2">
                        <RequirementBadge met={preview.length}    label={`≥ ${settings.min_length} chars`} />
                        <RequirementBadge met={preview.uppercase}  label="Uppercase"  />
                        <RequirementBadge met={preview.lowercase}  label="Lowercase"  />
                        <RequirementBadge met={preview.numbers}    label="Numbers"    />
                        <RequirementBadge met={preview.symbols}    label="Symbols"    />
                    </div>
                </div>
            </SettingsCard>

            <SettingsCard title="Password Expiry & History">
                <Field label="Password expiry (days)" hint="Set 0 to disable expiry. Recommended: 90 days.">
                    <input type="number" min={0} max={365} value={settings.password_expiry_days}
                        onChange={e => update("password.password_expiry_days", Number(e.target.value))} className={`${inputClass} max-w-40`} />
                </Field>
                <Field label="Password history count" hint="Prevent reuse of the last N passwords. Set 0 to disable.">
                    <input type="number" min={0} max={24} value={settings.password_history_count}
                        onChange={e => update("password.password_history_count", Number(e.target.value))} className={`${inputClass} max-w-40`} />
                </Field>
                <Field label="Force password reset on first login" hint="New user accounts must change password immediately." inline>
                    <Toggle checked={settings.force_reset_on_first_login} onChange={v => update("password.force_reset_on_first_login", v)} />
                </Field>
            </SettingsCard>
        </div>
    );
}

function SessionsTab({ settings, update }) {
    const [sessions, setSessions] = useState(activeSessions);

    const revokeSession = (id) => {
        setSessions(prev => prev.filter(s => s.id !== id));
        toastNotify.success("Session revoked.");
    };

    return (
        <div className="space-y-5">
            <SettingsCard title="Session Lifetime">
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Session lifetime (minutes)" hint="How long a session lasts with continuous activity.">
                        <input type="number" min={15} max={10080} value={settings.session_lifetime}
                            onChange={e => update("sessions.session_lifetime", Number(e.target.value))} className={inputClass} />
                    </Field>
                    <Field label="Idle timeout (minutes)" hint="Auto-logout after this period of inactivity.">
                        <input type="number" min={5} max={480} value={settings.idle_timeout}
                            onChange={e => update("sessions.idle_timeout", Number(e.target.value))} className={inputClass} />
                    </Field>
                </div>
                <Field label="Max concurrent sessions per user" hint="Additional sessions beyond this limit will be automatically terminated.">
                    <input type="number" min={1} max={10} value={settings.max_concurrent_sessions}
                        onChange={e => update("sessions.max_concurrent_sessions", Number(e.target.value))} className={`${inputClass} max-w-36`} />
                </Field>
                <Field label="Enforce single session" hint="Log out all other sessions when a new one starts." inline>
                    <Toggle checked={settings.single_session} onChange={v => update("sessions.single_session", v)} />
                </Field>
                <Field label="Force re-login on IP change" hint="Terminate session if the request IP changes mid-session." inline>
                    <Toggle checked={settings.force_relogin_on_ip_change} onChange={v => update("sessions.force_relogin_on_ip_change", v)} />
                </Field>
            </SettingsCard>

            <SettingsCard title="Active Sessions">
                <div className="mb-3 flex items-center justify-between">
                    <p className="text-xs text-slate-500">{sessions.length} active sessions across all users</p>
                    <button type="button" onClick={() => setSessions([sessions.find(s => s.current)].filter(Boolean))}
                        className="flex items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100">
                        <LogOut size={12} />Revoke all others
                    </button>
                </div>
                <div className="divide-y divide-slate-50 overflow-hidden rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                    {sessions.map((s) => (
                        <div key={s.id} className={`flex items-center gap-3 px-4 py-3 ${s.current ? "bg-emerald-50/40 dark:bg-emerald-950/10" : ""}`}>
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                {s.user.split(" ").map(n => n[0]).slice(0,2).join("")}
                            </div>
                            <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{s.user}</p>
                                    <span className="text-xs text-slate-400">·</span>
                                    <span className="text-xs text-slate-500">{s.role}</span>
                                    {s.current && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">Current session</span>}
                                </div>
                                <p className="mt-0.5 text-xs text-slate-400">{s.device} · {s.ip} · {s.location} · Started {s.started}</p>
                            </div>
                            {!s.current && (
                                <button type="button" onClick={() => revokeSession(s.id)} title="Revoke this session"
                                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-200 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700">
                                    <Trash2 size={13} />
                                </button>
                            )}
                        </div>
                    ))}
                </div>
            </SettingsCard>
        </div>
    );
}

function AccessControlTab({ settings, update }) {
    return (
        <div className="space-y-5">
            <SettingsCard title="IP Whitelist">
                <Field label="Enable IP whitelist" hint="Only listed IPs can access the admin panel. Use with caution — lock yourself out if wrong." inline>
                    <Toggle checked={settings.ip_whitelist_enabled} onChange={v => update("access.ip_whitelist_enabled", v)} />
                </Field>
                {settings.ip_whitelist_enabled && (
                    <Field label="Allowed IPs" hint="One IP or CIDR range per line. e.g. 103.82.14.0/24">
                        <textarea rows={4} value={settings.ip_whitelist} onChange={e => update("access.ip_whitelist", e.target.value)}
                            placeholder={"103.82.14.0/24\n27.147.162.88\n45.112.89.3"} className={`${inputClass} h-auto py-2 font-mono`} />
                    </Field>
                )}
                {settings.ip_whitelist_enabled && (
                    <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:bg-amber-950/20 dark:text-amber-300">
                        <AlertTriangle size={13} className="mt-0.5 shrink-0" />
                        <span>Make sure your own IP is included before saving. You will be locked out otherwise.</span>
                    </div>
                )}
            </SettingsCard>

            <SettingsCard title="IP Blacklist">
                <Field label="Enable IP blacklist" hint="Listed IPs are blocked from all admin access." inline>
                    <Toggle checked={settings.ip_blacklist_enabled} onChange={v => update("access.ip_blacklist_enabled", v)} />
                </Field>
                {settings.ip_blacklist_enabled && (
                    <Field label="Blocked IPs" hint="One IP or CIDR range per line.">
                        <textarea rows={4} value={settings.ip_blacklist} onChange={e => update("access.ip_blacklist", e.target.value)}
                            placeholder={"185.220.101.0/24\n91.108.4.0/22"} className={`${inputClass} h-auto py-2 font-mono`} />
                    </Field>
                )}
            </SettingsCard>

            <SettingsCard title="Country Restrictions">
                <Field label="Country restriction mode">
                    <select value={settings.country_restriction} onChange={e => update("access.country_restriction", e.target.value)} className={selectClass}>
                        <option value="none">None — all countries allowed</option>
                        <option value="allowlist">Allowlist — only listed countries</option>
                        <option value="blocklist">Blocklist — block listed countries</option>
                    </select>
                </Field>
                {settings.country_restriction !== "none" && (
                    <div className="flex items-start gap-2 rounded-lg bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                        Configure a GeoIP lookup service before enabling country restrictions.
                    </div>
                )}
            </SettingsCard>
        </div>
    );
}

function AuditTab({ settings, update }) {
    return (
        <div className="space-y-5">
            <SettingsCard title="Activity Logging">
                <Field label="Enable admin activity logging" hint="Records all user actions — create, update, delete, login, export." inline>
                    <Toggle checked={settings.activity_logging} onChange={v => update("audit.activity_logging", v)} />
                </Field>
                <Field label="Log retention (days)" hint="Logs older than this are automatically purged. Set 0 to keep forever.">
                    <input type="number" min={0} max={730} value={settings.log_retention_days}
                        onChange={e => update("audit.log_retention_days", Number(e.target.value))} className={`${inputClass} max-w-40`} />
                </Field>
                <div className="grid gap-3 sm:grid-cols-2">
                    {[
                        ["log_failed_logins",      "Log failed login attempts"],
                        ["log_password_changes",   "Log password changes"],
                        ["log_permission_changes", "Log permission / role changes"],
                    ].map(([key, label]) => (
                        <Field key={key} label={label} inline>
                            <Toggle checked={settings[key]} onChange={v => update(`audit.${key}`, v)} />
                        </Field>
                    ))}
                </div>
            </SettingsCard>

            <SettingsCard title="Security Alerts">
                <Field label="Alert on failed login threshold" hint="Send an alert when failed logins exceed this count in 10 minutes." inline>
                    <Toggle checked={settings.alert_on_failed_logins} onChange={v => update("audit.alert_on_failed_logins", v)} />
                </Field>
                {settings.alert_on_failed_logins && (
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Alert threshold (attempts)">
                            <input type="number" min={1} max={20} value={settings.alert_threshold}
                                onChange={e => update("audit.alert_threshold", Number(e.target.value))} className={inputClass} />
                        </Field>
                        <Field label="Security alert email" hint="Recipient for all security notifications.">
                            <input type="email" value={settings.alert_email} onChange={e => update("audit.alert_email", e.target.value)}
                                placeholder="security@gofly.com.bd" className={inputClass} />
                        </Field>
                    </div>
                )}
                <Field label="Send alerts to Slack" hint="Post security events to a Slack channel via webhook." inline>
                    <Toggle checked={settings.slack_security_alerts} onChange={v => update("audit.slack_security_alerts", v)} />
                </Field>
                {settings.slack_security_alerts && (
                    <Field label="Slack webhook URL">
                        <input type="url" value={settings.slack_webhook} onChange={e => update("audit.slack_webhook", e.target.value)}
                            placeholder="https://hooks.slack.com/services/…" className={inputClass} />
                    </Field>
                )}
            </SettingsCard>
        </div>
    );
}

/* ── merge helper ── */
function mergeDeep(defaults, loaded) {
    const result = { ...defaults };
    for (const key of Object.keys(defaults)) {
        if (loaded && typeof loaded[key] === "object" && loaded[key] !== null && !Array.isArray(loaded[key])) {
            result[key] = mergeDeep(defaults[key], loaded[key]);
        } else if (loaded && loaded[key] !== undefined) {
            result[key] = loaded[key];
        }
    }
    return result;
}

function setByPath(obj, path, value) {
    const keys = path.split(".");
    const result = { ...obj };
    let cur = result;
    for (let i = 0; i < keys.length - 1; i++) {
        cur[keys[i]] = { ...cur[keys[i]] };
        cur = cur[keys[i]];
    }
    cur[keys[keys.length - 1]] = value;
    return result;
}

/* ── main component ── */
export default function SecuritySettings() {
    const [settings, setSettings] = useState(DEFAULTS);
    const [original, setOriginal] = useState(DEFAULTS);
    const [activeTab, setActiveTab] = useState("authentication");
    const [loading, setLoading]   = useState(true);
    const [saving,  setSaving]    = useState(false);

    const isDirty = useMemo(() => JSON.stringify(settings) !== JSON.stringify(original), [settings, original]);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const res = await api.get("/settings/security");
            const next = mergeDeep(DEFAULTS, res.data?.data || {});
            setSettings(next);
            setOriginal(next);
        } catch {
            /* endpoint not yet implemented — use defaults silently */
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { load(); }, [load]);

    const update = useCallback((path, value) => {
        setSettings(curr => setByPath(curr, path, value));
    }, []);

    const save = async () => {
        if (!isDirty) { toastNotify.info("No security setting changes to save."); return; }
        setSaving(true);
        try {
            const res = await api.put("/settings/security", settings);
            const next = mergeDeep(DEFAULTS, res.data?.data || settings);
            setSettings(next);
            setOriginal(next);
            toastNotify.success(res.data?.message || "Security settings saved.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to save security settings.");
        } finally {
            setSaving(false);
        }
    };

    const reset = () => setSettings(original);

    if (loading) {
        return <div className="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-cDarkCharcoal dark:bg-cDarkView">Loading security settings…</div>;
    }

    const tabProps = { s: settings };

    return (
        <div className="space-y-5">
            {/* security health summary */}
            <div className={cardClass}>
                <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Security health</p>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {[
                        [settings.authentication.two_factor_required,    "2FA Enforced",      ShieldCheck, "emerald"],
                        [settings.authentication.captcha_enabled,         "CAPTCHA Active",    Shield,      "emerald"],
                        [settings.audit.activity_logging,                 "Audit Logging",     ShieldCheck, "emerald"],
                        [!settings.access.ip_whitelist_enabled,           "IP Whitelist Off",  ShieldOff,   "amber"],
                    ].map(([on, label, Icon, tone]) => (
                        <div key={label} className={`flex items-center gap-2.5 rounded-lg border p-3 ${on && tone === "emerald" ? "border-emerald-200 bg-emerald-50 dark:border-emerald-900/40 dark:bg-emerald-950/20" : tone === "amber" ? "border-amber-200 bg-amber-50 dark:border-amber-900/40 dark:bg-amber-950/20" : "border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900"}`}>
                            <Icon size={16} className={on && tone === "emerald" ? "text-emerald-600" : tone === "amber" ? "text-amber-600" : "text-slate-400"} />
                            <span className={`text-xs font-semibold ${on && tone === "emerald" ? "text-emerald-800 dark:text-emerald-300" : tone === "amber" ? "text-amber-800 dark:text-amber-300" : "text-slate-500"}`}>{label}</span>
                        </div>
                    ))}
                </div>
            </div>

            <SettingsTabs
                items={SECURITY_TABS}
                value={activeTab}
                onValueChange={setActiveTab}
            >
                <SettingsTabsContent value="authentication">
                    <AuthenticationTab settings={settings.authentication} update={update} />
                </SettingsTabsContent>
                <SettingsTabsContent value="password">
                    <PasswordTab settings={settings.password} update={update} />
                </SettingsTabsContent>
                <SettingsTabsContent value="sessions">
                    <SessionsTab settings={settings.sessions} update={update} />
                </SettingsTabsContent>
                <SettingsTabsContent value="access">
                    <AccessControlTab settings={settings.access} update={update} />
                </SettingsTabsContent>
                <SettingsTabsContent value="audit">
                    <AuditTab settings={settings.audit} update={update} />
                </SettingsTabsContent>
            </SettingsTabs>

            {/* sticky save bar */}
            <div className="flex items-center justify-between border-t border-slate-200 pt-5 dark:border-cDarkCharcoal">
                <p className="text-xs text-slate-400">
                    {isDirty ? "You have unsaved changes." : "All changes are saved."}
                </p>
                <div className="flex gap-2">
                    <Button variant="outline" onClick={reset} disabled={!isDirty || saving} title="Discard unsaved changes">
                        <RefreshCcw size={15} className="mr-1.5" />Reset
                    </Button>
                    <Button onClick={save} disabled={!isDirty || saving} title="Save security settings">
                        {saving ? <RefreshCcw size={15} className="mr-1.5 animate-spin" /> : <Save size={15} className="mr-1.5" />}
                        {saving ? "Saving…" : "Save security settings"}
                    </Button>
                </div>
            </div>
        </div>
    );
}
