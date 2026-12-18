import { GraduationCap, Plus, Trash2 } from "lucide-react";

import { Button } from "@backend/components/ui/button";
import useCan from "@backend/hooks/useCan";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { openFormModal } from "@backend/modal/ModalFormProvider";
import { formatDate, getAdminDateInputValue } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

import { EmptyState, IconChip } from "../../../../components/PageChrome";
import { hrmService } from "../../../../services/hrmService";

const TYPE_TONES = {
    education: "bg-indigo-50 text-indigo-600",
    experience: "bg-emerald-50 text-emerald-600",
    skill: "bg-amber-50 text-amber-600",
    certification: "bg-violet-50 text-violet-600",
};

const QUALIFICATION_TYPES = [
    { value: "education", label: "Education" },
    { value: "experience", label: "Experience" },
    { value: "skill", label: "Skill" },
    { value: "certification", label: "Certification" },
];

export default function QualificationsTab({ employee, onChanged }) {
    const can = useCan();
    const canEdit = can("hrm-employees-edit");
    const confirmModal = useConfirmAlertModalHook();

    const openQualificationModal = (qualification = null) => {
        openFormModal({
            mode: qualification ? "edit" : "create",
            title: qualification ? "Edit Qualification" : "Add Qualification",
            buttonName: qualification ? "Update" : "Add",
            maxWidth: "sm:max-w-lg",
            formColumns: 2,
            initialData: qualification ? {
                type: qualification.type,
                title: qualification.title,
                institution: qualification.institution || "",
                field_of_study: qualification.field_of_study || "",
                start_date: getAdminDateInputValue(qualification.start_date),
                end_date: getAdminDateInputValue(qualification.end_date),
                description: qualification.description || "",
            } : {
                type: "education", title: "", institution: "", field_of_study: "", start_date: "", end_date: "", description: "",
            },
            fields: [
                { name: "type", label: "Type", type: "select", required: true, options: QUALIFICATION_TYPES },
                { name: "title", label: "Title", type: "text", required: true, placeholder: "e.g. B.Sc in CSE" },
                { name: "institution", label: "Institution / Company", type: "text" },
                { name: "field_of_study", label: "Field of Study", type: "text" },
                { name: "start_date", label: "Start Date", type: "date" },
                { name: "end_date", label: "End Date", type: "date" },
                { name: "description", label: "Description", type: "textarea", colSpan: 2 },
            ],
            onSubmit: async ({ inputValues }) => {
                const payload = {
                    type: inputValues.type,
                    title: inputValues.title,
                    institution: inputValues.institution || null,
                    field_of_study: inputValues.field_of_study || null,
                    start_date: inputValues.start_date || null,
                    end_date: inputValues.end_date || null,
                    description: inputValues.description || null,
                };

                try {
                    const response = qualification
                        ? await hrmService.employees.qualifications.update(employee.id, qualification.id, payload)
                        : await hrmService.employees.qualifications.create(employee.id, payload);
                    toastNotify.success(response.data?.message || "Saved.");
                    onChanged?.();
                    return response;
                } catch (error) {
                    toastNotify.error(error.response?.data?.message || "Save failed");
                    throw error;
                }
            },
        });
    };

    const removeQualification = async (qualification) => {
        const confirmed = await confirmModal.configAlertModal({
            title: "Remove Qualification",
            message: `Remove "${qualification.title}"?`,
            type: "danger",
            confirmText: "Yes, Remove",
            cancelText: "Cancel",
        });

        if (!confirmed) return;

        try {
            await hrmService.employees.qualifications.destroy(employee.id, qualification.id);
            toastNotify.success("Qualification removed.");
            onChanged?.();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to remove");
        }
        confirmModal.handleAlertClose();
    };

    return (
        <div className="space-y-3">
            <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">Qualifications</h3>
                {canEdit && <Button type="button" size="sm" className="gap-1" title="Add qualification" onClick={() => openQualificationModal()}><Plus size={14} /> Add Qualification</Button>}
            </div>

            {employee.qualifications?.length ? (
                <div className="space-y-2">
                    {employee.qualifications.map((qualification) => (
                        <div key={qualification.id} className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm transition hover:border-slate-300">
                            <IconChip icon={GraduationCap} tone={TYPE_TONES[qualification.type] || "bg-slate-100 text-slate-600"} iconSize={17} />
                            <div className="min-w-0 flex-1">
                                {canEdit ? (
                                    <button type="button" onClick={() => openQualificationModal(qualification)} className="text-sm font-semibold text-slate-800 hover:text-cPrimary600">
                                        {qualification.title}
                                    </button>
                                ) : <p className="text-sm font-semibold text-slate-800">{qualification.title}</p>}
                                <div className="mt-0.5 text-xs text-slate-500">
                                    {QUALIFICATION_TYPES.find((t) => t.value === qualification.type)?.label} · {qualification.institution || "-"}
                                    {qualification.start_date && ` · ${formatDate(qualification.start_date)} to ${qualification.end_date ? formatDate(qualification.end_date) : "present"}`}
                                </div>
                            </div>
                            {canEdit && <Button type="button" variant="ghost" size="icon" title={`Remove ${qualification.title}`} onClick={() => removeQualification(qualification)}>
                                <Trash2 size={14} className="text-red-500" />
                            </Button>}
                        </div>
                    ))}
                </div>
            ) : (
                <div className="rounded-xl border border-dashed border-slate-200">
                    <EmptyState icon={GraduationCap} title="No qualifications recorded" description="Add education, experience, skills, or certifications for this employee." />
                </div>
            )}

            <ConfirmAlertModal
                alertModalContent={confirmModal.alertModalContent}
                handleAlertConfirm={confirmModal.handleAlertConfirm}
                handleAlertClose={confirmModal.handleAlertClose}
            />
        </div>
    );
}
