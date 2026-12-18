
import { AlertTriangle, Info, CheckCircle, CircleQuestionMark } from "lucide-react";
import { useEffect, useRef } from "react";

import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
} from "@backend/components/ui/alert-dialog";
import { Button } from "@backend/components/ui/button";

const icons = {
  danger: AlertTriangle,
  info: Info,
  warning: CircleQuestionMark,
  success: CheckCircle,
};

export function AppAlertModal({
  open,
  onOpenChange,
  title,
  description,
  type = "danger", // danger | info | success
  confirmText = "Confirm",
  cancelText = "Cancel",
  onConfirm,
  loading = false,
  allowEsc = true,
}) {
  const confirmRef = useRef(null);
  const Icon = icons[type];


  // Auto focus confirm button
  useEffect(() => {
    if (open) {
      setTimeout(() => confirmRef.current?.focus(), 50);
    }
  }, [open]);

  // Keyboard support
  useEffect(() => {
    if (!open || !allowEsc) return;

    const handler = (e) => {
      if (e.key === "Escape") {
        onOpenChange(false);
      }
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open]);

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>

        <AlertDialogHeader className="justify-center ">
          <div className="items-center  gap-2">
            {Icon && (
              <Icon
                className={`h-14 w-full ${
                  type === "danger" || type === "warning"
                    ? "text-red-500"
                    : type === "success"
                    ? "text-green-500"
                    : "text-blue-500"
                }`}
              />
            )}

            <AlertDialogTitle className="text-center">{title}</AlertDialogTitle>
          </div>

          {description && (
            <AlertDialogDescription  className="text-center">
              {description}
            </AlertDialogDescription>
          )}
        </AlertDialogHeader>

        <AlertDialogFooter className="justify-self-center">
          <AlertDialogCancel disabled={loading}>
            {cancelText}
          </AlertDialogCancel>
          <Button
            onClick={onConfirm}
            disabled={loading}
            className={
              type === "danger"
                ? "bg-red-600 hover:bg-red-700"
                : ""
            }
          >
            {loading ? "Processing..." : confirmText}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
