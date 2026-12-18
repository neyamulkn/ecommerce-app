import { LoaderCircle, UserRoundCheck } from "lucide-react";
import { useEffect, useState } from "react";

import StaffSelect from "@backend/components/input/StaffSelect";
import { Button } from "@backend/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@backend/components/ui/dialog";

export default function OrderAssignmentDialog({ order, open, saving, onOpenChange, onSave }) {
    const [staffId, setStaffId] = useState("");

    useEffect(() => {
        if (open) setStaffId(order.assigned_to ? String(order.assigned_to) : "");
    }, [open, order.assigned_to]);

    const save = async () => {
        const saved = await onSave(staffId || null);
        if (saved) onOpenChange(false);
    };

    return (
        <Dialog open={open} onOpenChange={(value) => !saving && onOpenChange(value)}>
            <DialogContent className="w-[min(520px,calc(100vw-2rem))] gap-0 overflow-hidden p-0">
                <DialogHeader className="border-b border-slate-200 px-5 py-4 text-left">
                    <DialogTitle className="flex items-center gap-2">
                        <UserRoundCheck className="size-5 text-blue-600" /> Assign order staff
                    </DialogTitle>
                    <DialogDescription>
                        The selected staff member can view {order.order_number} and receives a bell notification.
                    </DialogDescription>
                </DialogHeader>
                <div className="space-y-2 px-5 py-5">
                    <label className="text-sm font-semibold text-slate-800">Responsible staff</label>
                    <StaffSelect
                        value={staffId}
                        initialStaff={order.assigned_staff}
                        onChange={(value) => setStaffId(value || "")}
                        disabled={saving}
                    />
                    <p className="text-xs leading-5 text-slate-500">
                        Leave empty to remove the current assignment.
                    </p>
                </div>
                <DialogFooter className="border-t border-slate-200 bg-slate-50 px-5 py-4">
                    <Button type="button" variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>
                        Cancel
                    </Button>
                    <Button type="button" disabled={saving} onClick={save}>
                        {saving && <LoaderCircle className="mr-2 size-4 animate-spin" />}
                        Save assignment
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
