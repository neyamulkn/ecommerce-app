import { AlertTriangle, Info, CheckCircle, CircleQuestionMark } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import api from "@backend/api/axios";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@backend/components/ui/alert-dialog";
import { toastNotify } from "@backend/utils/toast";

//config hook
export function useConfirmAlertModalHook() {
    const resolverRef = useRef(null);
    const [alertModalContent, setAlertModalContent] = useState({ open: false });
    const configAlertModal = ({ title, message, type = "danger", actionUrl = null, confirmText="Yes Confirm", cancelText = "Cancel", allowEsc = true }) => new Promise((resolve) =>
    {
        resolverRef.current = resolve;
        setAlertModalContent({
            open: true,
            title,
            message,
            type,
            actionUrl,
            confirmText,
            cancelText,
            loading: false,
            allowEsc,
        });
    });

    const handleAlertConfirm = async () => {
        setAlertModalContent((prev) => ({ ...prev, confirmText:"Processing...", loading: true }));
        //if action url exist action perform
        if(alertModalContent.actionUrl){
            try{
                const res = await api.post(alertModalContent.actionUrl);
                if(res.data.status){
                    toastNotify.success(res.data.message);
                }else{
                    toastNotify.error(res.data.message);
                }

                //return promise
                resolverRef.current?.(true);
            }catch(err){
                console.log(err);
                toastNotify.error('Interval server error, Delete failed.');
            }
            handleAlertClose();
        }else{
            //return promise
            resolverRef.current?.(true);
        }
    };

    const handleAlertClose = () => {
        resolverRef.current?.(false);
        resolverRef.current = null;
        setAlertModalContent((prev) => ({ ...prev, open: false, loading: false }));
    };

    return {alertModalContent, setAlertModalContent, configAlertModal, handleAlertConfirm, handleAlertClose };
}

//confirm alert ui
export function ConfirmAlertModal({ alertModalContent, handleAlertConfirm, handleAlertClose }) {

    const {open, title, message, type, confirmText, cancelText, loading, allowEsc} = alertModalContent;

    // Keyboard shortcuts
    useEffect(() => {
        if (!open || !allowEsc) return;

        const handler = (e) => {
        if (e.key === "Escape") handleAlertClose();
        if (e.key === "Enter" && !loading) {
            handleAlertConfirm();
        }
        };

        window.addEventListener("keydown", handler);
        return () => window.removeEventListener("keydown", handler);
    }, [open,allowEsc]);

    const icons = {
        danger: AlertTriangle,
        info: Info,
        warning: CircleQuestionMark,
        success: CheckCircle,
    };

    const Icon = icons[type];

    const variantStyles = {
        danger: "bg-red-600 hover:bg-red-700",
        success: "bg-green-500 hover:bg-green-600",
        warning: "bg-orange-500 hover:bg-orange-600",
        info: "bg-blue-600 hover:bg-blue-700",
    };

    return (
    <AlertDialog open={open}>
      <AlertDialogContent>
        <AlertDialogHeader className="justify-center ">
          <div className="items-center gap-2">
            {Icon && (
              <Icon
                className={`h-14 w-full mb-4 ${
                  type === "danger"
                    ? "text-red-500"
                    : type === "success"
                    ? "text-green-500"
                    : type === "warning"
                    ? "text-orange-500"
                    : "text-blue-500"
                }`}
              />
            )}

            <AlertDialogTitle className="text-center">{title}</AlertDialogTitle>
          </div>

          {message && (
            <AlertDialogDescription  className="text-center">
              {message}
            </AlertDialogDescription>
          )}
        </AlertDialogHeader>

        <AlertDialogFooter className="justify-self-center">
          <AlertDialogCancel
            disabled={loading}
            onClick={handleAlertClose}
          >
            {cancelText}
          </AlertDialogCancel>

          <AlertDialogAction
            disabled={loading}
            className={variantStyles[type]}
            onClick={handleAlertConfirm}
          >
            {confirmText}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    );
}
