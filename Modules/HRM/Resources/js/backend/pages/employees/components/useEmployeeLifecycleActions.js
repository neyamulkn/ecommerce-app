import { useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { openFormModal } from "@backend/modal/ModalFormProvider";
import { formatDate, getAdminDateInputValue } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

import { hrmService } from "../../../services/hrmService";

export default function useEmployeeLifecycleActions({ onChanged } = {}) {
    const confirmModal = useConfirmAlertModalHook();

    const openEndEmployment = (employee) => {
        openFormModal({
            mode: "create",
            title: "End Employment",
            buttonName: "End Employment",
            maxWidth: "sm:max-w-lg",
            initialData: {
                exit_type: "resigned",
                resigned_at: getAdminDateInputValue(),
                reason: "",
                exit_note: "",
                disable_login: employee.user_id ? [true] : [],
            },
            fields: [
                { name: "exit_type", label: "Employment End Type", type: "select", required: true, options: [{ value: "resigned", label: "Resignation" }, { value: "terminated", label: "Termination" }] },
                { name: "resigned_at", label: "Last Working Date", type: "date", required: true },
                { name: "reason", label: "Reason", type: "text", required: true, placeholder: "Enter the reason for ending employment" },
                { name: "exit_note", label: "Internal Notes", type: "textarea", placeholder: "Optional handover or HR notes" },
                ...(employee.user_id ? [{ name: "disable_login", label: "Staff Login", type: "checkbox", options: [{ value: true, label: "Disable linked staff login" }] }] : []),
            ],
            onSubmit: async ({ inputValues }) => {
                const isTermination = inputValues.exit_type === "terminated";
                const disableLogin = Array.isArray(inputValues.disable_login) && inputValues.disable_login.length > 0;
                const confirmed = await confirmModal.configAlertModal({
                    title: "Confirm End Employment",
                    message: `${employee.name}'s employment will end by ${isTermination ? "termination" : "resignation"} on ${formatDate(inputValues.resigned_at)}.${employee.user_id && disableLogin ? " Their linked staff login will also be disabled." : ""}`,
                    type: "danger",
                    confirmText: "Confirm & End Employment",
                    cancelText: "Review Details",
                });

                if (!confirmed) throw new Error("Employment end cancelled.");

                const payload = {
                    resigned_at: inputValues.resigned_at,
                    reason: inputValues.reason,
                    exit_note: inputValues.exit_note || null,
                    disable_login: disableLogin,
                };

                try {
                    const response = isTermination
                        ? await hrmService.employees.terminate(employee.id, payload)
                        : await hrmService.employees.resign(employee.id, payload);
                    toastNotify.success(response.data?.message || "Employee updated.");
                    confirmModal.handleAlertClose();
                    await onChanged?.(employee);
                    return response;
                } catch (error) {
                    confirmModal.handleAlertClose();
                    toastNotify.error(error.response?.data?.message || "Action failed");
                    throw error;
                }
            },
        });
    };

    const reactivate = async (employee) => {
        const confirmed = await confirmModal.configAlertModal({
            title: "Reactivate Employee",
            message: `${employee.name} will return to active employment. Staff login access is not automatically enabled.`,
            type: "warning",
            confirmText: "Yes, Reactivate",
            cancelText: "Cancel",
        });

        if (!confirmed) return;

        try {
            await hrmService.employees.reactivate(employee.id);
            toastNotify.success("Employee reactivated");
            await onChanged?.(employee);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to reactivate");
        } finally {
            confirmModal.handleAlertClose();
        }
    };

    return {
        openEndEmployment,
        reactivate,
        confirmModalProps: {
            alertModalContent: confirmModal.alertModalContent,
            handleAlertConfirm: confirmModal.handleAlertConfirm,
            handleAlertClose: confirmModal.handleAlertClose,
        },
    };
}
