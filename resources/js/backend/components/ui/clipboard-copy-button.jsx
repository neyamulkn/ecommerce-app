import { Check, Copy, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { cn } from "@backend/lib/utils";
import { copyTextToClipboard } from "@backend/utils/clipboard";
import { toastNotify } from "@backend/utils/toast";

export default function ClipboardCopyButton({
    text,
    label = "Copy",
    copiedLabel = "Copied",
    errorLabel = "Copy failed",
    errorMessage = "Could not copy. Please select and copy the text manually.",
    resetAfter = 2000,
    className,
    disabled = false,
    onCopyResult,
    ...props
}) {
    const [status, setStatus] = useState("idle");
    const resetTimer = useRef(null);

    useEffect(
        () => () => {
            if (resetTimer.current) window.clearTimeout(resetTimer.current);
        },
        [],
    );

    const copy = async () => {
        const copied = await copyTextToClipboard({ text: String(text ?? ""), notify: false });

        setStatus(copied ? "copied" : "error");

        if (!copied) {
            toastNotify.error(errorMessage);
        }

        onCopyResult?.(copied);

        if (resetTimer.current) window.clearTimeout(resetTimer.current);
        resetTimer.current = window.setTimeout(() => setStatus("idle"), resetAfter);
    };

    const Icon = status === "copied" ? Check : status === "error" ? TriangleAlert : Copy;
    const buttonLabel =
        status === "copied" ? copiedLabel : status === "error" ? errorLabel : label;

    return (
        <button
            {...props}
            type="button"
            onClick={copy}
            disabled={disabled || String(text ?? "").length === 0}
            className={cn(
                "inline-flex items-center gap-1 transition disabled:cursor-not-allowed disabled:opacity-50",
                className,
                status === "copied" && "text-emerald-400",
                status === "error" && "text-rose-400",
            )}
            aria-live="polite"
        >
            <Icon className="h-3.5 w-3.5" />
            <span>{buttonLabel}</span>
        </button>
    );
}
