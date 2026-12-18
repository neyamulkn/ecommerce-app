import { crmService } from "../services/crmService";

export async function confirmDuplicateLeadIfNeeded(payload, confirmModal, labels = {}) {
    if (!hasDuplicateCheckValue(payload)) {
        return true;
    }

    const response = await crmService.checkLeadDuplicates(duplicateCheckPayload(payload));
    const duplicateData = response.data?.data || {};

    if (!duplicateData.has_duplicates) {
        return true;
    }

    try {
        return await confirmModal.configAlertModal({
            title: labels.title || "Possible duplicate lead found",
            message: duplicateWarningMessage(duplicateData),
            type: "warning",
            confirmText: labels.confirmText || "Save Anyway",
            cancelText: labels.cancelText || "Review First",
        });
    } finally {
        confirmModal.handleAlertClose();
    }
}

export function leadDuplicateFieldHint(fieldName, leadId = null) {
    return async ({ inputValues, value }) => {
        const payload = duplicateCheckPayload({
            ...inputValues,
            id: leadId || inputValues.id,
            [fieldName]: value,
        });

        if (!payload[fieldName]) {
            return null;
        }

        const response = await crmService.checkLeadDuplicates(payload);
        const duplicateData = response.data?.data || {};
        const matches = duplicateMatchesForField(duplicateData, fieldName);

        if (matches.length === 0) {
            return null;
        }

        return {
            message: duplicateFieldMessage(fieldName, matches[0]),
            matches,
            className: "text-amber-600",
        };
    };
}

function duplicateCheckPayload(payload) {
    return {
        id: payload.id,
        name: payload.name,
        company_name: payload.company_name,
        email: payload.email,
        phone: payload.phone,
    };
}

function hasDuplicateCheckValue(payload) {
    return Boolean(payload.email || payload.phone || (payload.company_name && payload.name));
}

function duplicateWarningMessage(data) {
    const leads = data.matches?.leads || [];
    const customers = data.matches?.customers || [];
    const firstLead = leads[0];
    const firstCustomer = customers[0];
    const firstMatch = firstLead || firstCustomer;
    const matchType = firstLead ? "lead" : "customer";
    const fields = firstMatch?.matched_fields?.length
        ? formatDuplicateFieldList(firstMatch.matched_fields)
        : "contact fields";
    const name = firstMatch ? duplicateRecordTitle(firstMatch) : "existing CRM record";

    return `Found ${leads.length} matching lead(s) and ${customers.length} matching customer(s). Closest ${matchType}: ${name}. Matched: ${fields}. Continue only if this is a new opportunity.`;
}

function duplicateMatchesForField(data, fieldName) {
    const leads = (data.matches?.leads || []).map((match) => ({ ...match, recordType: "lead" }));
    const customers = (data.matches?.customers || []).map((match) => ({ ...match, recordType: "customer" }));

    return [...leads, ...customers].filter((match) => (match.matched_fields || []).includes(fieldName));
}

function duplicateFieldMessage(fieldName, firstMatch) {
    const fieldLabel = duplicateFieldLabel(fieldName);
    const recordType = firstMatch.recordType === "customer" ? "customer" : "lead";

    return `${fieldLabel} already exists on ${recordType}.`;
}

function formatDuplicateFieldList(fields) {
    return fields.map(duplicateFieldLabel).join(", ");
}

function duplicateFieldLabel(fieldName) {
    const labels = {
        email: "Email",
        phone: "Phone",
        company_name: "Company",
        name: "Name",
    };

    return labels[fieldName] || fieldName;
}

function duplicateRecordTitle(match) {
    return [match.code, match.name || match.company_name || match.email || match.phone]
        .filter(Boolean)
        .join(" - ");
}
