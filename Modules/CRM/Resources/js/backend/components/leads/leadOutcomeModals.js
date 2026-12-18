import { openFormModal } from "@backend/modal/ModalFormProvider";
import { toastNotify } from "@backend/utils/toast";
import { crmService } from "../../services/crmService";
import { BOOL_OPTIONS, initialFormData, normalizePayload } from "../../utils/crmFormHelpers";
import { confirmDuplicateLeadIfNeeded } from "../../utils/leadDuplicateChecks";

const LOST_REASON_OPTIONS = [
    { value: "", label: "Select a reason" },
    { value: "price", label: "Price / Budget" },
    { value: "competitor", label: "Chose a Competitor" },
    { value: "no_response", label: "No Response" },
    { value: "timing", label: "Timing Not Suitable" },
    { value: "requirements_changed", label: "Requirements Changed" },
    { value: "duplicate", label: "Duplicate Lead" },
    { value: "other", label: "Other" },
];

export async function openLeadConversionModal({
    lead,
    confirmModal,
    onConverted,
    staffOptions = [],
}) {
    let customerOptions = [];

    try {
        const response = await crmService.checkLeadDuplicates({
            id: lead.id,
            email: lead.email,
            phone: lead.phone,
        });
        customerOptions = (response.data?.data?.matches?.customers || [])
            .filter((customer) => {
                const matchedFields = customer.matched_fields || [];
                return matchedFields.includes("email")
                    || (matchedFields.includes("phone") && (!lead.email || !customer.email));
            })
            .map((customer) => {
                const matchedFields = customer.matched_fields || [];
                const matchLabel = matchedFields.includes("email") ? "Email match" : "Phone match";

                return {
                    value: String(customer.id),
                    label: `${[customer.code, customer.name || customer.email || customer.phone]
                        .filter(Boolean)
                        .join(" - ")} (${matchLabel})`,
                };
            });
    } catch {
        toastNotify.error("Could not check existing customers. Please try again.");
        return;
    }

    const fields = conversionFields({ staffOptions, customerOptions });

    openFormModal({
        mode: "create",
        title: "Convert Lead to Customer",
        description: "Review the details and save this lead as a customer.",
        buttonName: "Convert Customer",
        maxWidth: "w-[min(760px,calc(100vw-2rem))]",
        formColumns: 2,
        initialData: initialFormData(fields, {
            name: lead.name,
            first_name: lead.name || "",
            last_name: "",
            company_name: lead.company_name,
            email: lead.email,
            phone: lead.phone,
            whatsapp_number: lead.whatsapp_number,
            website: lead.website,
            assigned_to: lead.assigned_to,
            portal_email: lead.email,
            send_set_password_email: ["true"],
            country: lead.country,
            state: lead.state,
            city: lead.city,
            zip_code: lead.zip_code,
            address: lead.address,
            portal_enabled: "false",
        }),
        fields,
        onSubmit: async ({ inputValues }) => {
            const payload = normalizePayload("customers", inputValues);

            payload.customer_type = "individual";
            payload.name = composeCustomerName(payload.first_name, payload.last_name);

            Object.entries(hiddenCustomerPayload(lead)).forEach(([key, value]) => {
                if (payload[key] === undefined) {
                    payload[key] = value;
                }
            });

            payload.send_set_password_email = Array.isArray(payload.send_set_password_email)
                ? payload.send_set_password_email.includes("true")
                : Boolean(payload.send_set_password_email);

            const duplicatePayload = {
                id: lead.id,
                email: payload.email || payload.portal_email,
                phone: payload.phone,
            };

            if (!payload.portal_enabled) {
                delete payload.portal_email;
                delete payload.portal_password;
                delete payload.portal_password_confirmation;
                delete payload.send_set_password_email;
            }

            const canContinue = payload.existing_customer_id
                ? true
                : await confirmDuplicateLeadIfNeeded(duplicatePayload, confirmModal, {
                    title: "Matching CRM record found",
                    confirmText: "Create New Customer",
                });

            if (!canContinue) {
                toastNotify.info("Lead conversion cancelled. Review the matching record first.");
                throw new Error("Duplicate lead conversion cancelled.");
            }

            const response = await crmService.convertLead(lead.id, payload);
            const customer = response.data?.data;

            toastNotify.success(response.data?.message || "Lead converted to customer.");
            await onConverted?.(customer, response);

            return response;
        },
    });
}

export function openLeadLostModal({ lead, onLost }) {
    const fields = [
        {
            name: "lost_reason",
            label: "Lost Reason",
            type: "select",
            required: true,
            options: LOST_REASON_OPTIONS,
            placeholder: "Select why this lead was lost",
        },
        {
            name: "lost_reason_note",
            label: "Details",
            type: "textarea",
            rows: 3,
            placeholder: "Add useful context for future reporting (optional)",
            colSpan: "full",
        },
    ];

    openFormModal({
        mode: "create",
        title: "Mark Lead as Lost",
        buttonName: "Mark as Lost",
        maxWidth: "w-[min(560px,calc(100vw-2rem))]",
        formColumns: 1,
        initialData: initialFormData(fields, {
            lost_reason: lead.lost_reason || "",
            lost_reason_note: lead.lost_reason_note || "",
        }),
        fields,
        onSubmit: async ({ inputValues }) => {
            const response = await crmService.update("leads", lead.id, {
                status: "lost",
                lost_reason: inputValues.lost_reason,
                lost_reason_note: inputValues.lost_reason_note || null,
            });

            toastNotify.success(response.data?.message || "Lead marked as lost.");
            await onLost?.(response.data?.data, response);

            return response;
        },
    });
}

function conversionFields({ staffOptions, customerOptions }) {
    return [
        {
            name: "first_name",
            label: "First Name",
            type: "text",
            required: true,
            placeholder: "Enter first name",
        },
        {
            name: "last_name",
            label: "Last Name",
            type: "text",
            placeholder: "Enter last name",
        },
        {
            name: "company_name",
            label: "Company Name",
            type: "text",
            placeholder: "Enter company name (optional)",
        },
        { name: "phone", label: "Phone", type: "text", required: true, placeholder: "Enter phone number" },
        { name: "email", label: "Email", type: "email", placeholder: "Enter email address" },
        { name: "whatsapp_number", label: "WhatsApp", type: "text", placeholder: "Enter WhatsApp number" },
        { name: "website", label: "Website", type: "url", placeholder: "https://example.com" },
        ...(customerOptions.length ? [{
            name: "existing_customer_id",
            label: "Customer Record",
            type: "select",
            options: [
                { value: "", label: "Create a new customer" },
                ...customerOptions,
            ],
            note: "Select a matching customer only when you have verified it is the same person.",
            colSpan: "full",
        }] : []),
        { name: "assigned_to", label: "Assigned To", type: "staff-select", options: staffOptions, placeholder: "Search and select staff" },
        { name: "country", label: "Country", type: "country-select", valueMode: "name", placeholder: "Select country" },
        { name: "state", label: "State / Province / Region", type: "text", placeholder: "e.g. Dhaka" },
        { name: "city", label: "City", type: "text", placeholder: "e.g. Dhaka" },
        { name: "zip_code", label: "Postal Code", type: "text", placeholder: "Enter postal code" },
        { name: "address", label: "Address", type: "textarea", rows: 1, colSpan: "full", placeholder: "Street address, building, floor..." },
        {
            name: "portal_enabled",
            label: "Portal Access",
            type: "radio",
            options: BOOL_OPTIONS,
            note: "When enabled, the customer receives a secure account setup link and creates their own password.",
        },
        {
            name: "portal_email",
            label: "Portal Login Email",
            type: "email",
            required: true,
            placeholder: "Enter login email",
            onDepend: { dependField: "portal_enabled", value: "true" },
            note: "Used for the customer portal account.",
        },
        {
            name: "portal_password",
            label: "Password",
            type: "password",
            minLength: 8,
            placeholder: "Leave blank to let customer set password",
            onDepend: { dependField: "portal_enabled", value: "true" },
        },
        {
            name: "portal_password_confirmation",
            label: "Confirm Password",
            type: "password",
            minLength: 8,
            placeholder: "Confirm password",
            onDepend: { dependField: "portal_enabled", value: "true" },
        },
        {
            name: "send_set_password_email",
            label: "Send Set Password Email",
            type: "checkbox",
            options: [{ value: "true", label: "Send setup email to customer" }],
            onDepend: { dependField: "portal_enabled", value: "true" },
            note: "Customer will receive a secure link to set their own password.",
            colSpan: "full",
        },
    ];
}

function composeCustomerName(firstName, lastName) {
    return [firstName, lastName]
        .map((value) => String(value || "").trim())
        .filter(Boolean)
        .join(" ");
}

function hiddenCustomerPayload(lead = {}) {
    return Object.fromEntries(
        Object.entries({
            source: lead.source,
            priority: lead.priority,
            customer_group: lead.customer_group,
            assigned_to: lead.assigned_to,
            preferred_contact_channel: lead.preferred_contact_channel,
            preferred_language: lead.preferred_language,
        }).filter(([, value]) => value !== undefined && value !== null && value !== "")
    );
}
