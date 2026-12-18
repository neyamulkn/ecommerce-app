import { toastNotify } from "./toast";

export async function copyTextToClipboard({
    text,
    successMessage = "Copied.",
    errorMessage = "Could not copy.",
    notify = true,
}) {
    try {
        await writeClipboardText(text);

        if (notify) {
            toastNotify.success(successMessage);
        }

        return true;
    } catch {
        if (notify) {
            toastNotify.error(errorMessage);
        }

        return false;
    }
}

async function writeClipboardText(text) {
    if (navigator.clipboard?.writeText) {
        try {
            await navigator.clipboard.writeText(text);
            return;
        } catch {
            // Fall back for non-secure local/admin contexts.
        }
    }

    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.top = "-9999px";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.select();

    try {
        const copied = document.execCommand("copy");

        if (!copied) {
            throw new Error("Copy command failed.");
        }
    } finally {
        document.body.removeChild(textarea);
    }
}
