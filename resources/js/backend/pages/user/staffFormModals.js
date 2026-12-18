import api from "@backend/api/axios";
import { openFormModal } from "@backend/modal/ModalFormProvider";
import { toastNotify } from "@backend/utils/toast";

const PASSWORD_MIN_LENGTH = 8;
const STATUS_OPTIONS = [
    { value: "active", label: "Active" },
    { value: "inactive", label: "Inactive" },
];

function passwordField(name, label, placeholder) {
    return {
        name,
        label,
        type: "password",
        required: true,
        minLength: PASSWORD_MIN_LENGTH,
        placeholder,
    };
}

function validatePasswordConfirmation(inputValues) {
    if (inputValues.password === inputValues.password_confirmation) return;

    const message = "Password confirmation does not match";
    toastNotify.error(message);
    throw new Error(message);
}

function buildStaffFormData(inputValues, staffMember = null) {
    const formData = new FormData();

    ["name", "email", "phone"].forEach((field) => {
        formData.append(field, inputValues[field] ?? "");
    });
    formData.append("status", inputValues.status || "active");

    if (staffMember) {
        formData.append("_method", "PUT");
        formData.append("remove_photo", inputValues.remove_photo ? "1" : "0");
    } else {
        formData.append("password", inputValues.password || "");
        formData.append("password_confirmation", inputValues.password_confirmation || "");
    }

    (inputValues.role_ids || []).forEach((roleId) => {
        formData.append("role_ids[]", Number(roleId));
    });

    if (inputValues.photo instanceof File) formData.append("photo", inputValues.photo);

    return formData;
}

function getInitialStaffData(staffMember) {
    if (!staffMember) {
        return {
            name: "",
            email: "",
            phone: "",
            status: "active",
            password: "",
            password_confirmation: "",
            role_ids: [],
        };
    }

    return {
        name: staffMember.name,
        email: staffMember.email,
        phone: staffMember.phone || "",
        status: staffMember.status || "active",
        remove_photo: false,
        role_ids: staffMember.roles?.map((role) => role.id) || [],
    };
}

export function openStaffFormModal({ staffMember = null, roles = [], canChangeStatus = false, onSaved }) {
    const editing = Boolean(staffMember);

    openFormModal({
        mode: editing ? "edit" : "create",
        title: editing ? "Edit Staff" : "Add Staff",
        description: editing
            ? "Update the staff member's account details, access and profile photo."
            : "Create a secure staff account and assign the appropriate access roles.",
        buttonName: editing ? "Update Staff" : "Create Staff",
        maxWidth: "sm:max-w-3xl",
        formColumns: 2,
        initialData: getInitialStaffData(staffMember),
        fields: [
            {
                name: "name",
                label: "Full Name",
                type: "text",
                required: true,
                maxLength: 255,
                placeholder: "Enter full name",
                fullWidth: true,
            },
            {
                name: "email",
                label: "Email Address",
                type: "email",
                required: true,
                maxLength: 255,
                placeholder: "name@example.com",
            },
            {
                name: "phone",
                label: "Phone Number",
                type: "text",
                maxLength: 30,
                placeholder: "Enter phone number",
            },
            ...(editing && canChangeStatus ? [
                {
                    name: "status",
                    label: "Account Status",
                    type: "select",
                    options: STATUS_OPTIONS,
                    required: true,
                },
            ] : []),
            ...(!editing ? [
                passwordField("password", "Password", "Enter a secure password"),
                passwordField("password_confirmation", "Confirm Password", "Re-enter the password"),
            ] : []),
            {
                name: "photo",
                label: "Profile Photo",
                type: "file",
                accept: ".jpg,.jpeg,.png,.webp",
                maxSize: "10MB",
                previewUrl: staffMember?.photo_url,
                previewAlt: staffMember?.name,
                previewLabel: "Current photo",
                removeName: editing ? "remove_photo" : undefined,
                helpText: "JPG, JPEG, PNG or WebP. Maximum file size: 10 MB.",
                fullWidth: !editing,
            },
            {
                name: "role_ids",
                label: "Roles & Permissions",
                type: "checkbox",
                options: roles.map((role) => ({ value: role.id, label: role.name })),
                required: true,
                helpText: "Select at least one role to define this staff member's access.",
                fullWidth: true,
            },
        ],
        onSubmit: async ({ inputValues }) => {
            if (!editing) validatePasswordConfirmation(inputValues);

            try {
                const endpoint = editing ? `/staff/update/${staffMember.id}` : "/staff/store";
                const response = await api.post(endpoint, buildStaffFormData(inputValues, staffMember), {
                    headers: { "Content-Type": "multipart/form-data" },
                });

                if (!response.data?.status) throw new Error(response.data?.message || "Save failed");
                toastNotify.success(response.data?.message || (editing ? "Staff updated successfully" : "Staff created successfully"));
                window.dispatchEvent(new Event("backend:sidebar-refresh"));
                await onSaved?.(response.data);
                return response;
            } catch (error) {
                toastNotify.error(error.response?.data?.message || error.message || "Save failed");
                throw error;
            }
        },
    });
}

export function openStaffPasswordResetModal(staffMember) {
    openFormModal({
        mode: "password-reset",
        title: `Reset Password - ${staffMember.name}`,
        buttonName: "Reset Password",
        maxWidth: "sm:max-w-md",
        initialData: { password: "", password_confirmation: "" },
        fields: [
            passwordField("password", "New Password", "Enter new password"),
            passwordField("password_confirmation", "Confirm Password", "Confirm new password"),
        ],
        onSubmit: async ({ inputValues }) => {
            validatePasswordConfirmation(inputValues);

            try {
                const response = await api.post(`/staff/${staffMember.id}/password-reset`, inputValues);
                toastNotify.success("Password reset successfully");
                return response;
            } catch (error) {
                toastNotify.error(error.response?.data?.message || "Password reset failed");
                throw error;
            }
        },
    });
}
