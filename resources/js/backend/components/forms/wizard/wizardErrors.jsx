import { useEffect, useRef } from "react";

/** A wizard in a dialog: the whole screen on a phone, a centred window from tablets up. */
export const WIZARD_DIALOG_CLASS =
    "flex h-[100dvh] max-h-[100dvh] w-screen flex-col gap-3 rounded-none border-0 p-3 sm:grid sm:h-auto sm:max-h-[95vh] sm:w-[min(1080px,calc(100vw-2rem))] sm:gap-4 sm:rounded-lg sm:border sm:p-6";
export const WIZARD_HEADER_CLASS = "border-b pb-3 pr-8 text-left sm:pb-4";
export const WIZARD_BODY_CLASS = "min-h-0 w-full flex-1 overflow-y-auto sm:max-h-[78vh] sm:flex-none";

/**
 * The step an error belongs to, or -1. A step lists its fields; a nested error such as applicants.0.email or
 * payment_details.reference_no belongs to the step that lists its first part.
 */
export function firstStepWithError(steps, errorKeys = []) {
    return steps.findIndex((step) =>
        (step.fields || []).some((field) =>
            errorKeys.some((key) => key === field || key.startsWith(`${field}.`))
        )
    );
}

/** What the server refused, above the wizard, so a failed save is never silent whichever step the error is on. */
export function WizardSaveErrors({ errors = {}, title = "This was not saved. Please fix:" }) {
    const boxRef = useRef(null);
    const entries = Object.entries(errors || {});

    useEffect(() => {
        if (entries.length) boxRef.current?.scrollIntoView({ block: "nearest" });
    }, [entries.length]);

    if (!entries.length) return null;

    return (
        <div ref={boxRef} role="alert" className="mb-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <p className="font-semibold">{title}</p>
            <ul className="mt-1 list-inside list-disc">
                {entries.map(([field, message]) => (
                    <li key={field}>{Array.isArray(message) ? message[0] : message}</li>
                ))}
            </ul>
        </div>
    );
}
