import { labelizeActivity } from "@backend/components/activity/activityPresentation";
import { ROUTES } from "@backend/lib/routes";

const SENSITIVE_FIELD = /(password|passcode|secret|token|api[_-]?key|authorization|cookie|credential)/i;

export function sanitizeAuditValue(value, key = "") {
    if (SENSITIVE_FIELD.test(key)) return "[REDACTED]";
    if (Array.isArray(value)) return value.map((item) => sanitizeAuditValue(item));
    if (value && typeof value === "object") {
        return Object.fromEntries(
            Object.entries(value).map(([childKey, childValue]) => [childKey, sanitizeAuditValue(childValue, childKey)]),
        );
    }

    return value;
}

export function flattenAuditValue(value, prefix = "", output = {}) {
    const sanitized = sanitizeAuditValue(value);
    if (!sanitized || typeof sanitized !== "object" || Array.isArray(sanitized)) return output;

    Object.entries(sanitized).forEach(([key, childValue]) => {
        const path = prefix ? `${prefix}.${key}` : key;
        if (childValue && typeof childValue === "object" && !Array.isArray(childValue)) {
            flattenAuditValue(childValue, path, output);
        } else {
            output[path] = childValue;
        }
    });

    return output;
}

export function auditDisplayValue(value) {
    if (value === undefined || value === null || value === "") return "Not set";
    if (typeof value === "boolean") return value ? "Yes" : "No";
    if (typeof value === "object") return JSON.stringify(value);

    return String(value);
}

export function activitySubject(log) {
    if (!log?.subject_type || !log?.subject_id) return null;

    const model = log.subject_type.split("\\").pop();
    const subject = { label: `${labelizeActivity(model)} #${log.subject_id}`, url: null };

    if (model === "CrmLead") {
        subject.url = `/admin/crm/leads/${log.subject_id}`;
    } else if (model === "Customer" || model === "CrmCustomer") {
        subject.url = `/admin/customers/${log.subject_id}/profile`;
    } else if (model === "Proposal") {
        subject.url = `/admin/proposals/${log.subject_id}`;
    } else if (model === "Quotation") {
        subject.url = `/admin/quotations/${log.subject_id}`;
    } else if (model === "SupportTicket") {
        subject.url = `/admin/support-tickets/tickets/${log.subject_id}`;
    } else if (model === "EcommerceOrder") {
        subject.url = `/admin/ecommerce/orders/${log.subject_id}`;
    } else if (model === "User") {
        subject.url = ROUTES.user.profile(log.subject_id);
    }

    return subject;
}
