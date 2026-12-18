import { AlertCircle, CheckCircle2, Clock3, Loader2, Sparkles } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { Button } from "@backend/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@backend/components/ui/dialog";
import { ROUTES } from "@backend/lib/routes";

const groupOptions = [
    { value: "all", label: "All Areas" },
    { value: "backend", label: "Admin Panel" },
    { value: "frontend", label: "Public Website" },
    { value: "shared", label: "Admin Panel & Website" },
];

const inputClass =
    "mt-2 h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100";

export default function AutoTranslateModal({
    open,
    busy,
    languages = [],
    fixedLanguageCode = null,
    initialGroup = "all",
    enabled,
    providerConfigured,
    queueStatus,
    onClose,
    onSubmit,
}) {
    const targetLanguages = useMemo(
        () =>
            languages.filter(
                (language) =>
                    language?.code &&
                    String(language.code).toLowerCase() !== "en" &&
                    language.status !== false &&
                    Number(language.status ?? 1) !== 0
            ),
        [languages]
    );
    const fixedLanguage = targetLanguages.find((language) => language.code === fixedLanguageCode);
    const displayedLanguage =
        fixedLanguage || (targetLanguages.length === 1 ? targetLanguages[0] : null);
    const [targetLocale, setTargetLocale] = useState("");
    const [translationGroup, setTranslationGroup] = useState("all");

    useEffect(() => {
        if (!open) return;

        setTargetLocale(
            fixedLanguage?.code || (targetLanguages.length === 1 ? targetLanguages[0].code : "")
        );
        setTranslationGroup(
            groupOptions.some((option) => option.value === initialGroup) ? initialGroup : "all"
        );
    }, [fixedLanguage?.code, initialGroup, open, targetLanguages]);

    const queueState = queueStatus?.state || "checking";
    const cannotStart =
        busy ||
        !targetLocale ||
        !enabled ||
        !providerConfigured ||
        queueState === "checking" ||
        queueState === "unavailable";

    return (
        <Dialog open={open} onOpenChange={(next) => !next && !busy && onClose()}>
            <DialogContent className="w-[min(620px,calc(100vw-2rem))] gap-0 overflow-hidden p-0">
                <DialogHeader className="border-b border-slate-100 px-6 py-5">
                    <DialogTitle className="flex items-center gap-2">
                        <Sparkles className="text-violet-600" size={20} />
                        Auto Translate Missing Text
                    </DialogTitle>
                    <DialogDescription>
                        Fill empty translations automatically. Existing completed translations will
                        not change.
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-5 px-6 py-5">
                    {!displayedLanguage ? (
                        <label className="block text-sm font-medium text-slate-700">
                            Which language do you want to translate?
                            <select
                                className={inputClass}
                                value={targetLocale}
                                onChange={(event) => setTargetLocale(event.target.value)}
                                disabled={busy}
                            >
                                {targetLanguages.length > 1 ? (
                                    <option value="">Select a language</option>
                                ) : null}
                                {targetLanguages.map((language) => (
                                    <option key={language.code} value={language.code}>
                                        {language.label || language.code}
                                    </option>
                                ))}
                            </select>
                        </label>
                    ) : (
                        <div className="rounded-xl border border-violet-100 bg-violet-50/60 p-4">
                            <p className="text-xs font-medium uppercase tracking-wide text-violet-600">
                                Language
                            </p>
                            <p className="mt-1 font-semibold text-slate-900">
                                {displayedLanguage.label || displayedLanguage.code}
                            </p>
                        </div>
                    )}

                    <label className="block text-sm font-medium text-slate-700">
                        Where should missing text be translated?
                        <select
                            className={inputClass}
                            value={translationGroup}
                            onChange={(event) => setTranslationGroup(event.target.value)}
                            disabled={busy}
                        >
                            {groupOptions.map((option) => (
                                <option key={option.value} value={option.value}>
                                    {option.label}
                                </option>
                            ))}
                        </select>
                    </label>

                    {!enabled ? (
                        <ReadinessMessage
                            state="unavailable"
                            message="Auto Translate is disabled in Translation Settings."
                            settingsLink
                        />
                    ) : !providerConfigured ? (
                        <ReadinessMessage
                            state="unavailable"
                            message="Set up and test a translation provider before starting Auto Translate."
                            settingsLink
                        />
                    ) : targetLanguages.length === 0 ? (
                        <ReadinessMessage
                            state="unavailable"
                            message="Add and activate a non-English language before starting Auto Translate."
                        />
                    ) : (
                        <ReadinessMessage
                            state={queueState}
                            message={
                                queueState === "waiting"
                                    ? "Translation will start automatically when background processing is running."
                                    : queueState === "unavailable"
                                      ? "Set up background processing before starting Auto Translate."
                                      : queueStatus?.message
                            }
                            queueLink={queueState !== "ready"}
                        />
                    )}
                </div>

                <DialogFooter className="border-t border-slate-100 bg-slate-50/70 px-6 py-4">
                    <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        disabled={cannotStart}
                        onClick={() => onSubmit({ locale: targetLocale, group: translationGroup })}
                    >
                        {busy ? (
                            <Loader2 className="animate-spin" size={16} />
                        ) : (
                            <Sparkles size={16} />
                        )}
                        {busy ? "Starting..." : "Start Auto Translate"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function ReadinessMessage({ state, message, queueLink = false, settingsLink = false }) {
    const presentation =
        {
            ready: {
                icon: CheckCircle2,
                classes: "border-emerald-200 bg-emerald-50 text-emerald-800",
                title: "Ready to translate",
            },
            waiting: {
                icon: Clock3,
                classes: "border-amber-200 bg-amber-50 text-amber-800",
                title: "Waiting for background processing",
            },
            checking: {
                icon: Loader2,
                classes: "border-slate-200 bg-slate-50 text-slate-700",
                title: "Checking background processing...",
            },
            unavailable: {
                icon: AlertCircle,
                classes: "border-red-200 bg-red-50 text-red-700",
                title: "Setup required",
            },
        }[state] || null;
    const Icon = presentation?.icon || AlertCircle;

    return (
        <div
            className={`flex items-start gap-3 rounded-xl border p-4 text-sm ${presentation?.classes || "border-slate-200 bg-slate-50"}`}
        >
            <Icon
                className={
                    state === "checking" ? "mt-0.5 shrink-0 animate-spin" : "mt-0.5 shrink-0"
                }
                size={18}
            />
            <div>
                <p className="font-semibold">{presentation?.title}</p>
                <p className="mt-1 text-xs leading-5 opacity-90">
                    {message || "Please wait while the queue status is checked."}
                </p>
                {queueLink ? (
                    <Link
                        className="mt-2 inline-block text-xs font-semibold underline"
                        to={`${ROUTES.queue}&queueTab=setup`}
                    >
                        Set Up Background Processing
                    </Link>
                ) : null}
                {settingsLink ? (
                    <Link
                        className="mt-2 inline-block text-xs font-semibold underline"
                        to={`${ROUTES.setting.list}?tab=translation`}
                    >
                        Open Translation Settings
                    </Link>
                ) : null}
            </div>
        </div>
    );
}
