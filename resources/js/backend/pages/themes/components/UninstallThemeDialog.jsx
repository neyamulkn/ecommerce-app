import { Trash2 } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@backend/components/ui/button";
import { Checkbox } from "@backend/components/ui/checkbox";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@backend/components/ui/dialog";
import { Spinner } from "@backend/components/ui/spinner";

export default function UninstallThemeDialog({ theme, loading, onOpenChange, onConfirm }) {
    const [deleteData, setDeleteData] = useState(false);

    useEffect(() => {
        setDeleteData(false);
    }, [theme]);

    return (
        <Dialog open={!!theme} onOpenChange={(open) => !loading && onOpenChange(open)}>
            <DialogContent className="w-[min(520px,calc(100vw-2rem))] rounded-2xl">
                <DialogHeader>
                    <DialogTitle>Uninstall "{theme?.label}"?</DialogTitle>
                    <DialogDescription className="leading-6">
                        The theme will be removed from your list. Your pages and content are not deleted. You can
                        install it again from the Store whenever you like.
                    </DialogDescription>
                </DialogHeader>

                <label className="flex cursor-pointer items-start gap-3 rounded-xl border common-border-color p-4">
                    <Checkbox
                        checked={deleteData}
                        onCheckedChange={(checked) => setDeleteData(checked === true)}
                        disabled={loading}
                        className="mt-0.5"
                    />
                    <span className="space-y-0.5">
                        <span className="block text-sm font-semibold text-cPageTitle">
                            Also remove this theme's layouts
                        </span>
                        <span className="block text-xs text-cGray500">
                            Deletes the pages' layouts, footer and menus you set up for this theme. This cannot be
                            undone.
                        </span>
                    </span>
                </label>

                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
                        Cancel
                    </Button>
                    <Button variant="destructive" onClick={() => onConfirm({ deleteData })} disabled={loading}>
                        {loading ? <Spinner className="h-4 w-4" /> : <Trash2 className="h-4 w-4" />}
                        {loading ? "Uninstalling..." : "Uninstall"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
