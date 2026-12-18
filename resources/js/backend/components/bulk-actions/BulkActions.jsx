import { CheckSquare2, X } from "lucide-react";
import { useMemo, useState } from "react";

import BulkActionDialog from "@backend/components/bulk-actions/BulkActionDialog";
import { Button } from "@backend/components/ui/button";
import { cn } from "@backend/lib/utils";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";

const allowAction = () => true;

export default function BulkActions({
    actions = [],
    selectedIds = [],
    onClear,
    onCompleted,
    can = allowAction,
    entityName = "record",
    entityNamePlural = `${entityName}s`,
    selectionContext = {},
    floating = false,
    className,
}) {
    const [activeAction, setActiveAction] = useState(null);
    const confirmModal = useConfirmAlertModalHook();
    const actionContext = useMemo(
        () => ({ selectedIds, selectedCount: selectedIds.length, ...selectionContext }),
        [selectedIds, selectionContext]
    );
    const availableActions = useMemo(
        () => actions.filter((action) => {
            const isVisible = typeof action.visible === "function"
                ? action.visible(actionContext)
                : action.visible !== false;

            return isVisible && can(action.permission);
        }),
        [actionContext, actions, can]
    );

    if (!selectedIds.length || !availableActions.length) return null;

    const isActionDisabled = (action) => (
        typeof action.disabled === "function" && action.disabled(actionContext)
    );

    const chooseAction = async (key) => {
        const action = availableActions.find((item) => item.key === key);
        if (!action || isActionDisabled(action)) return;

        const isConfirmOnly = !action.component && !(action.fields || []).length;
        if (isConfirmOnly) {
            const message = typeof action.confirm === "function"
                ? action.confirm(selectedIds.length, actionContext)
                : action.confirm;
            const confirmed = await confirmModal.configAlertModal({
                title: action.dialogTitle || action.label || "Confirm action",
                message: message || `Apply this action to ${selectedIds.length} selected records?`,
                type: action.variant === "danger" ? "danger" : "info",
                confirmText: action.confirmLabel || action.label || "Confirm",
                cancelText: "Cancel",
                allowEsc: true,
            });

            if (!confirmed) return;

            try {
                await action.handler({ selectedIds, values: {}, action });
                onCompleted?.(action);
            } catch {
                // The page-level handler owns API error feedback.
            } finally {
                confirmModal.handleAlertClose();
            }
            return;
        }

        setActiveAction(action);
    };

    return (
        <>
            <div
                className={cn(
                    "flex flex-col items-start justify-center gap-1 overflow-x-auto bg-white px-3 py-1.5 sm:px-4",
                    floating
                        ? "absolute inset-x-0 top-full z-20 min-h-12 border common-border-color shadow-sm md:inset-y-0 md:right-auto md:h-full md:w-max md:max-w-[calc(100%-22rem)] md:rounded-tl-xl md:border-y-0 md:border-l-0 md:shadow-none"
                        : "border-x border-t common-border-color",
                    className
                )}
            >
                <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs font-semibold text-blue-700">
                    <CheckSquare2 className="size-3.5" />
                    <span>
                        {selectedIds.length}
                        <span className="hidden sm:inline"> {selectedIds.length === 1 ? entityName : entityNamePlural}</span>
                        <span> selected</span>
                    </span>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                    {availableActions.map((action) => {
                        const ActionIcon = action.icon;
                        const isDanger = action.variant === "danger";
                        const disabled = isActionDisabled(action);

                        return (
                            <Button
                                key={action.key}
                                type="button"
                                variant="outline"
                                size="sm"
                                className={cn(
                                    "shadow-none",
                                    isDanger
                                        ? "border-red-100 bg-red-50 text-red-600 hover:border-red-200 hover:bg-red-100 hover:text-red-700"
                                        : "border-blue-100 bg-blue-50 text-blue-700 hover:border-blue-200 hover:bg-blue-100 hover:text-blue-800"
                                )}
                                disabled={disabled}
                                onClick={() => chooseAction(action.key)}
                                title={disabled && action.disabledReason ? action.disabledReason : action.label}
                            >
                                {ActionIcon ? <ActionIcon /> : null}
                                {action.label}
                            </Button>
                        );
                    })}

                    <span className="mx-0.5 h-5 w-px shrink-0 bg-slate-200" aria-hidden="true" />
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="px-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                        onClick={onClear}
                        title={`Clear selected ${entityNamePlural}`}
                    >
                        <X /> <span className="hidden sm:inline">Clear</span>
                    </Button>
                </div>
            </div>

            <BulkActionDialog
                action={activeAction}
                selectedIds={selectedIds}
                open={Boolean(activeAction)}
                onOpenChange={(open) => !open && setActiveAction(null)}
                onCompleted={onCompleted}
                selectionContext={selectionContext}
            />

            <ConfirmAlertModal
                alertModalContent={confirmModal.alertModalContent}
                handleAlertConfirm={confirmModal.handleAlertConfirm}
                handleAlertClose={confirmModal.handleAlertClose}
            />
        </>
    );
}
