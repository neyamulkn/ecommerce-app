import { useEffect, useState } from "react";

import CommonModal from "@backend/components/modal/CommonModal";
import { toastNotify } from "@backend/utils/toast";

import { googleSheetsService } from "../../services/googleSheetsService";
import { firstError } from "./GoogleSheetsUi";

const steps = [
    "Open your Google Sheet (the one your form writes responses to).",
    "Go to Extensions → Apps Script, delete any code there and paste the script below. Save.",
    "Select installTrigger in the function list and click Run. Approve the permissions.",
    "Run sendHeaders once. Your columns then appear in this connection's field mapping.",
    "Map the fields here. Every new form response now arrives in CRM → Leads instantly.",
    "Optional: run syncExistingRows to import rows that were already in the sheet.",
];

export default function SetupModal({ connection, canRegenerate, onClose }) {
    const [setup, setSetup] = useState(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (!connection) return;
        setSetup(null);
        googleSheetsService
            .setup(connection.id)
            .then(({ data }) => setSetup(data.data))
            .catch((error) => {
                toastNotify.error(firstError(error, "Unable to load setup details."));
                onClose();
            });
    }, [connection, onClose]);

    if (!connection) return null;

    const copy = async (text, label) => {
        try {
            await navigator.clipboard.writeText(text);
            toastNotify.success(`${label} copied.`);
        } catch {
            toastNotify.error("Copy failed. Select the text and copy it manually.");
        }
    };

    const regenerate = async () => {
        if (!globalThis.confirm("Regenerate the secret? The current Apps Script stops working until you paste the new code.")) {
            return;
        }
        setBusy(true);
        try {
            const { data } = await googleSheetsService.regenerateSecret(connection.id);
            setSetup(data.data);
            toastNotify.success(data.message);
        } catch (error) {
            toastNotify.error(firstError(error, "Unable to regenerate the secret."));
        } finally {
            setBusy(false);
        }
    };

    return (
        <CommonModal
            isOpen
            onClose={onClose}
            title={`Connect "${connection.name}"`}
            width="max-w-4xl"
            height="max-h-[75vh]"
        >
            {!setup ? (
                <p className="py-10 text-center text-sm text-slate-500">Loading setup…</p>
            ) : (
                <div className="space-y-5 pt-4">
                    <ol className="list-decimal space-y-1.5 pl-5 text-sm text-slate-700">
                        {steps.map((step) => (
                            <li key={step}>{step}</li>
                        ))}
                    </ol>

                    <CopyRow
                        label="Webhook URL"
                        value={setup.webhook_url}
                        onCopy={() => copy(setup.webhook_url, "Webhook URL")}
                    />

                    <div className="space-y-2">
                        <div className="flex items-center justify-between gap-3">
                            <span className="text-sm font-semibold text-slate-900">
                                Apps Script
                            </span>
                            <div className="flex gap-2">
                                {canRegenerate ? (
                                    <button
                                        type="button"
                                        title="Generate a new webhook secret"
                                        disabled={busy}
                                        className="rounded-lg border border-rose-200 px-3 py-1.5 text-sm font-semibold text-rose-600 disabled:opacity-60"
                                        onClick={regenerate}
                                    >
                                        Regenerate secret
                                    </button>
                                ) : null}
                                <button
                                    type="button"
                                    title="Copy the Apps Script"
                                    className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-semibold text-white"
                                    onClick={() => copy(setup.apps_script, "Apps Script")}
                                >
                                    Copy script
                                </button>
                            </div>
                        </div>
                        <pre className="max-h-80 overflow-auto rounded-lg bg-slate-900 p-4 text-xs leading-relaxed text-slate-100">
                            {setup.apps_script}
                        </pre>
                        <p className="text-xs text-slate-500">
                            The script contains this connection&apos;s secret. Share it only with
                            people who manage the sheet.
                        </p>
                    </div>
                </div>
            )}
        </CommonModal>
    );
}

function CopyRow({ label, value, onCopy }) {
    return (
        <div className="space-y-1.5">
            <span className="text-sm font-semibold text-slate-900">{label}</span>
            <div className="flex gap-2">
                <input
                    readOnly
                    value={value}
                    className="h-10 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-xs"
                    onFocus={(event) => event.target.select()}
                />
                <button
                    type="button"
                    title={`Copy ${label}`}
                    className="rounded-lg border px-3 text-sm font-semibold"
                    onClick={onCopy}
                >
                    Copy
                </button>
            </div>
        </div>
    );
}
