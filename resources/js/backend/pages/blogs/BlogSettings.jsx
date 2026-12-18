import { BookOpen, MessageSquare, Rss, Save, ShieldCheck, UserRound } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import useCan from "@backend/hooks/useCan";
import { blogService, unwrap } from "@backend/services/blogService";
import { toastNotify } from "@backend/utils/toast";

import { BlogHeader } from "./BlogUi";

const toggles = [
    { key: "comments_enabled", label: "Comments", note: "Allow discussions on eligible posts", icon: MessageSquare },
    { key: "moderate_comments", label: "Moderation", note: "Hold new comments for editorial approval", icon: ShieldCheck },
    { key: "allow_guest_comments", label: "Guest comments", note: "Let visitors comment without an account", icon: UserRound },
    { key: "rss_enabled", label: "RSS feed", note: "Make published stories available to feed readers", icon: Rss },
    { key: "show_author", label: "Author identity", note: "Show the publishing staff member on article pages", icon: UserRound },
    { key: "show_reading_time", label: "Reading time", note: "Show the calculated estimate on cards and articles", icon: BookOpen },
];

export default function BlogSettings() {
    const can = useCan();
    const canEdit = can("blog-settings-edit");
    const [form, setForm] = useState(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [loadError, setLoadError] = useState("");

    const loadSettings = useCallback(async () => {
        setLoading(true);
        setLoadError("");

        try {
            setForm(unwrap(await blogService.settings()));
        } catch (error) {
            const message = error.response?.data?.message || "Unable to load settings.";
            setLoadError(message);
            toastNotify.error(message);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadSettings();
    }, [loadSettings]);

    const updateField = (key, value) => {
        if (!canEdit) return;
        setForm((current) => ({ ...current, [key]: value }));
    };

    const save = async () => {
        if (!canEdit || saving) return;

        setSaving(true);
        try {
            const payload = Object.fromEntries(toggles.map(({ key }) => [key, Boolean(form[key])]));
            setForm(unwrap(await blogService.updateSettings(payload)));
            toastNotify.success("Blog settings updated.");
        } catch (error) {
            const validationErrors = error.response?.data?.errors;
            const firstError = validationErrors ? Object.values(validationErrors).flat()[0] : null;
            toastNotify.error(firstError || error.response?.data?.message || "Unable to save settings.");
        } finally {
            setSaving(false);
        }
    };

    if (loading) return <div className="h-80 animate-pulse rounded-2xl bg-slate-100" />;

    if (loadError || !form) {
        return (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center">
                <p className="text-sm font-semibold text-rose-700">{loadError || "Blog settings are unavailable."}</p>
                <button type="button" title="Retry loading settings" onClick={loadSettings} className="mt-4 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white">Retry</button>
            </div>
        );
    }

    return (
        <div className="space-y-5">
            <BlogHeader eyebrow="Publishing controls" title="Blog settings" subtitle="Control public article presentation, feeds, and community participation." />

            {!canEdit ? <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">You have read-only access to Blog settings.</div> : null}

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="font-bold text-slate-900">Experience and moderation</h2>
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                    {toggles.map(({ key, label, note, icon: Icon }) => (
                        <button
                            type="button"
                            title={canEdit ? `Toggle ${label}` : `${label} is read-only`}
                            key={key}
                            disabled={!canEdit}
                            onClick={() => updateField(key, !form[key])}
                            className="flex items-center justify-between rounded-2xl border border-slate-200 p-4 text-left disabled:cursor-not-allowed disabled:opacity-70"
                        >
                            <span className="flex items-center gap-3">
                                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600"><Icon size={19} /></span>
                                <span><span className="block text-sm font-semibold text-slate-900">{label}</span><span className="block text-xs text-slate-500">{note}</span></span>
                            </span>
                            <span className={`flex h-7 w-12 items-center rounded-full p-1 transition ${form[key] ? "bg-indigo-600" : "bg-slate-300"}`}>
                                <span className={`h-5 w-5 rounded-full bg-white transition ${form[key] ? "translate-x-5" : ""}`} />
                            </span>
                        </button>
                    ))}
                </div>
            </section>

            {canEdit ? <div className="flex justify-end"><button type="button" title="Save Blog settings" disabled={saving} onClick={save} className="inline-flex h-11 items-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white disabled:opacity-60"><Save size={16} />{saving ? "Saving…" : "Save settings"}</button></div> : null}
        </div>
    );
}
