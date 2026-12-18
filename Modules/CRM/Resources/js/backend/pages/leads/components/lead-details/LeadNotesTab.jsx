import useCan from "@backend/hooks/useCan";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { openFormModal } from "@backend/modal/ModalFormProvider";
import { toastNotify } from "@backend/utils/toast";
import { crmService } from "../../../../services/crmService";
import { initialFormData, normalizePayload } from "../../../../utils/crmFormHelpers";
import LeadManageTab from "./LeadManageTab";
import { permissionsFor } from "./leadDetailHelpers.jsx";

const config = {
    title: "Note",
    entity: "notes",
    columns: ["note", "created_at"],
    showPreviewAction: false,
};

const fields = [
    { name: "note", label: "Note", type: "textarea", required: true, placeholder: "Enter note", colSpan: "full" },
];

export default function LeadNotesTab({ lead, rows = [], onChanged }) {
    const can = useCan();
    const confirmModal = useConfirmAlertModalHook();
    const permissions = permissionsFor(can, "notes");

    const openForm = (row = null) => {
        const editing = Boolean(row);

        openFormModal({
            mode: editing ? "edit" : "create",
            title: `${editing ? "Edit" : "Add"} Note`,
            buttonName: editing ? "Save Changes" : "Create",
            maxWidth: "w-[min(560px,calc(100vw-2rem))]",
            formColumns: 2,
            initialData: initialFormData(fields, row || {}),
            fields,
            onSubmit: async ({ inputValues }) => {
                const payload = normalizePayload("notes", { is_private: false, is_pinned: false, ...inputValues, related_entity: "lead", related_id: lead.id });
                const response = editing
                    ? await crmService.update("notes", row.id, payload)
                    : await crmService.create("notes", payload);

                toastNotify.success(response.data?.message || "Note saved.");
                onChanged?.();
                return response;
            },
        });
    };

    const removeNote = async (row) => {
        const confirmed = await confirmModal.configAlertModal({
            title: "Delete Note",
            message: "This record will be deleted from the lead workspace.",
            type: "danger",
            confirmText: "Delete",
            cancelText: "Cancel",
        });

        if (!confirmed) return;

        try {
            await crmService.remove("notes", row.id);
            toastNotify.success("Note deleted.");
            onChanged?.();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to delete note");
        } finally {
            confirmModal.handleAlertClose();
        }
    };

    return (
        <>
            <LeadManageTab
                config={{ ...config, permissions }}
                rows={rows}
                onAdd={() => openForm()}
                onEdit={openForm}
                onDelete={removeNote}
            />
            <ConfirmAlertModal
                alertModalContent={confirmModal.alertModalContent}
                handleAlertConfirm={confirmModal.handleAlertConfirm}
                handleAlertClose={confirmModal.handleAlertClose}
            />
        </>
    );
}
