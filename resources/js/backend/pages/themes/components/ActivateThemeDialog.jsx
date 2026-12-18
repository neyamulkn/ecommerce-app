import { Palette } from "lucide-react";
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

export default function ActivateThemeDialog({ theme, loading, onOpenChange, onConfirm }) {
    const [includeDemo, setIncludeDemo] = useState(false);

    useEffect(() => {
        setIncludeDemo(false);
    }, [theme]);

    return (
        <Dialog open={!!theme} onOpenChange={(open) => !loading && onOpenChange(open)}>
            <DialogContent className="w-[min(520px,calc(100vw-2rem))] rounded-2xl">
                <DialogHeader>
                    <DialogTitle>Activate "{theme?.label}"?</DialogTitle>
                    <DialogDescription className="leading-6">
                        Your website will switch to this theme. All your pages and content stay exactly as they
                        are, only the look of the site changes. You can go back to your previous theme at any time.
                    </DialogDescription>
                </DialogHeader>

                {theme?.has_demo ? (
                    <label className="flex cursor-pointer items-start gap-3 rounded-xl border common-border-color p-4">
                        <Checkbox
                            checked={includeDemo}
                            onCheckedChange={(checked) => setIncludeDemo(checked === true)}
                            disabled={loading}
                            className="mt-0.5"
                        />
                        <span className="space-y-0.5">
                            <span className="block text-sm font-semibold text-cPageTitle">Add sample pages</span>
                            <span className="block text-xs text-cGray500">
                                Adds this theme's footer, menus and ready-made pages. Pages you already have are not changed.
                            </span>
                        </span>
                    </label>
                ) : null}

                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
                        Cancel
                    </Button>
                    <Button onClick={() => onConfirm({ includeDemo })} disabled={loading}>
                        {loading ? <Spinner className="h-4 w-4" /> : <Palette className="h-4 w-4" />}
                        {loading ? "Activating..." : "Activate theme"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
