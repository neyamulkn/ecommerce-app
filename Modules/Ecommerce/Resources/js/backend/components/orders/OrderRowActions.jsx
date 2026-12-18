import {
    Ban,
    CheckCircle2,
    CreditCard,
    FileText,
    History,
    RefreshCw,
    UserRoundCheck,
} from "lucide-react";
import { useState } from "react";

import { TableMoreButton, TableViewButton } from "@backend/components/ui/buttons";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuSub,
    DropdownMenuSubContent,
    DropdownMenuSubTrigger,
    DropdownMenuTrigger,
} from "@backend/components/ui/dropdown-menu";

import OrderAssignmentDialog from "./OrderAssignmentDialog";
import OrderCancellationDialog from "../../pages/orders/details/OrderCancellationDialog";

const workflowStatuses = [
    { status: "pending", label: "Pending", icon: RefreshCw },
    { status: "confirmed", label: "Confirmed", icon: CheckCircle2 },
    { status: "completed", label: "Delivered", icon: CheckCircle2 },
];

const nextStatuses = (current) => {
    if (current === "pending") return workflowStatuses.filter((item) => item.status === "confirmed");
    return [];
};

export default function OrderRowActions({
    order,
    canEdit,
    canCancel,
    canAssign,
    canViewInvoice,
    updating,
    onOpenQuick,
    onViewFull,
    onOpenInvoice,
    onStatusChange,
    onAssignStaff,
}) {
    const [assignmentOpen, setAssignmentOpen] = useState(false);
    const [cancellationOpen, setCancellationOpen] = useState(false);
    const statusOptions = canEdit ? nextStatuses(order.order_status) : [];
    const showCancel =
        canCancel &&
        !["paid", "partial"].includes(order.payment_status) &&
        !["partially_shipped", "shipped", "completed", "cancelled"].includes(
            order.order_status
        );

    return (
        <div className="flex items-center justify-end gap-2" onClick={(event) => event.stopPropagation()}>
            <TableViewButton
                type="button"
                onClick={onOpenQuick}
                title={`View ${order.order_number}`}
            >
                View
            </TableViewButton>

            <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                    <TableMoreButton
                        aria-label={`More actions for ${order.order_number}`}
                        title="More actions"
                    />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-44">
                    {order.invoice && canViewInvoice && (
                        <DropdownMenuItem onSelect={onOpenInvoice}>
                            <FileText className="size-4" /> Invoice & print
                        </DropdownMenuItem>
                    )}
                    <DropdownMenuItem onSelect={() => onViewFull("payment")}>
                        <CreditCard className="size-4" /> Payment details
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => onViewFull("timeline")}>
                        <History className="size-4" /> View timeline
                    </DropdownMenuItem>
                    {statusOptions.length > 0 && (
                        <DropdownMenuSub>
                            <DropdownMenuSubTrigger disabled={updating}>
                                <RefreshCw className={`size-4 ${updating ? "animate-spin" : ""}`} />
                                Change status
                            </DropdownMenuSubTrigger>
                            <DropdownMenuSubContent className="min-w-40">
                                {statusOptions.map(({ status, label, icon: Icon }) => (
                                    <DropdownMenuItem
                                        key={status}
                                        onSelect={() => onStatusChange(status)}
                                    >
                                        <Icon className="size-4" /> {label}
                                    </DropdownMenuItem>
                                ))}
                            </DropdownMenuSubContent>
                        </DropdownMenuSub>
                    )}
                    {canAssign && (
                        <DropdownMenuItem onSelect={() => setAssignmentOpen(true)}>
                            <UserRoundCheck className="size-4" />
                            {order.assigned_to ? "Change assigned staff" : "Assign staff"}
                        </DropdownMenuItem>
                    )}
                    {showCancel && (
                        <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                                onSelect={() => setCancellationOpen(true)}
                                className="text-rose-600 focus:text-rose-600"
                            >
                                <Ban className="size-4" /> Cancel order
                            </DropdownMenuItem>
                        </>
                    )}
                </DropdownMenuContent>
            </DropdownMenu>
            {canAssign && (
                <OrderAssignmentDialog
                    order={order}
                    open={assignmentOpen}
                    saving={updating}
                    onOpenChange={setAssignmentOpen}
                    onSave={onAssignStaff}
                />
            )}
            <OrderCancellationDialog
                open={cancellationOpen}
                orderNumber={order.order_number}
                saving={updating}
                onClose={() => setCancellationOpen(false)}
                onConfirm={async (reason) => {
                    const updated = await onStatusChange("cancelled", reason);
                    if (updated) setCancellationOpen(false);
                }}
            />
        </div>
    );
}
