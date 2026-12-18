import { useEffect, useState } from "react";

import InputSelect from "@backend/components/input/InputSelect";
import StaffSelect from "@backend/components/input/StaffSelect";
import ToggleButton from "@backend/components/input/toggle/ToggleButton";
import CommonModal from "@backend/components/modal/CommonModal";
import { toastNotify } from "@backend/utils/toast";

import { googleSheetsService } from "../../services/googleSheetsService";
import { Field, ModalActions, firstError, titleCase } from "./GoogleSheetsUi";

const emptyConnection = {
    name: "",
    sheet_url: "",
    is_active: true,
    lead_source: "",
    lead_status: "",
    lead_priority: "",
    assigned_to: "",
    store_unmapped_columns: true,
    skip_duplicate_phone: true,
    field_mappings: [],
};

// Column name hints used by "Auto map" to suggest a CRM field for each sheet column.
const autoMapHints = [
    ["email", /e-?mail/i],
    ["whatsapp_number", /whats\s*app/i],
    ["phone", /phone|mobile|contact\s*no|cell/i],
    ["company_name", /company|organi[sz]ation|business/i],
    ["website", /website|url/i],
    ["country", /country/i],
    ["state", /state|province|division/i],
    ["city", /city|town/i],
    ["address", /address/i],
    ["subject", /subject|service|interested/i],
    ["description", /message|comment|note|details|requirement/i],
    ["name", /name/i],
];

export default function ConnectionModal({ value, meta, onClose, onSaved }) {
    const [form, setForm] = useState(emptyConnection);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (value) {
            setForm({
                ...emptyConnection,
                ...value,
                assigned_to: value.assigned_to ?? "",
                lead_priority: value.lead_priority ?? "",
                field_mappings: (value.field_mappings || []).map((mapping) => ({
                    ...mapping,
                    custom_key: mapping.custom_key ?? "",
                })),
            });
        }
    }, [value]);

    if (!value) return null;

    const columns = value.detected_columns || [];
    const fieldOptions = meta.lead_fields || [];
    const set = (key, next) => setForm((current) => ({ ...current, [key]: next }));
    const setMapping = (index, patch) =>
        set(
            "field_mappings",
            form.field_mappings.map((mapping, position) =>
                position === index ? { ...mapping, ...patch } : mapping
            )
        );

    const addMapping = (column = "") =>
        set("field_mappings", [
            ...form.field_mappings,
            { column, field: "name", custom_key: "" },
        ]);

    const autoMap = () => {
        const mapped = new Set(form.field_mappings.map((mapping) => mapping.column));
        const suggestions = columns
            .filter((column) => !mapped.has(column) && column.toLowerCase() !== "timestamp")
            .map((column) => {
                const hint = autoMapHints.find(([, pattern]) => pattern.test(column));
                return hint
                    ? { column, field: hint[0], custom_key: "" }
                    : { column, field: "custom", custom_key: toKey(column) };
            });

        if (!suggestions.length) {
            toastNotify.info("Every detected column is already mapped.");
            return;
        }
        set("field_mappings", [...form.field_mappings, ...suggestions]);
    };

    const save = async () => {
        setSaving(true);
        const payload = {
            ...form,
            sheet_url: form.sheet_url || null,
            lead_priority: form.lead_priority || null,
            assigned_to: form.assigned_to || null,
            field_mappings: form.field_mappings.map((mapping) => ({
                column: mapping.column,
                field: mapping.field,
                custom_key: mapping.field === "custom" ? mapping.custom_key : null,
            })),
        };
        try {
            const { data } = value.id
                ? await googleSheetsService.update(value.id, payload)
                : await googleSheetsService.create(payload);
            toastNotify.success(data.message || "Connection saved.");
            onSaved(data.data, !value.id);
            onClose();
        } catch (error) {
            toastNotify.error(firstError(error, "Unable to save connection."));
        } finally {
            setSaving(false);
        }
    };

    return (
        <CommonModal
            isOpen
            onClose={onClose}
            title={value.id ? "Edit Google Sheet connection" : "Add Google Sheet connection"}
            width="max-w-4xl"
            footer={
                <ModalActions
                    saving={saving}
                    onClose={onClose}
                    onSave={save}
                    label="Save connection"
                />
            }
        >
            <div className="space-y-6 pt-4">
                <section className="grid gap-4 sm:grid-cols-2">
                    <Field
                        label="Connection name"
                        required
                        value={form.name}
                        placeholder="Website enquiry form"
                        onChange={(next) => set("name", next)}
                    />
                    <Field
                        label="Google Sheet URL"
                        value={form.sheet_url}
                        placeholder="https://docs.google.com/spreadsheets/d/..."
                        onChange={(next) => set("sheet_url", next)}
                    />
                </section>

                <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                            <h3 className="font-semibold text-slate-900">Field mapping</h3>
                            <p className="mt-1 text-xs text-slate-500">
                                Map each sheet column to a CRM lead field. Column names must
                                match the sheet header exactly.
                            </p>
                        </div>
                        <div className="flex gap-2">
                            {columns.length ? (
                                <button
                                    type="button"
                                    title="Suggest a CRM field for each detected column"
                                    className="rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm font-semibold text-blue-700"
                                    onClick={autoMap}
                                >
                                    Auto map
                                </button>
                            ) : null}
                            <button
                                type="button"
                                title="Add a field mapping"
                                className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white"
                                onClick={() => addMapping()}
                            >
                                Add field
                            </button>
                        </div>
                    </div>

                    {columns.length ? (
                        <p className="text-xs text-slate-500">
                            Detected columns: {columns.join(", ")}
                        </p>
                    ) : (
                        <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
                            No columns detected yet. Save this connection, install the Apps
                            Script and run <strong>sendHeaders</strong> to load your sheet
                            columns, or type the column names yourself.
                        </p>
                    )}

                    <datalist id="google-sheet-columns">
                        {columns.map((column) => (
                            <option key={column} value={column} />
                        ))}
                    </datalist>

                    {form.field_mappings.length ? (
                        <div className="space-y-2">
                            {form.field_mappings.map((mapping, index) => (
                                <div
                                    key={index}
                                    className="grid items-end gap-2 rounded-lg border border-slate-200 bg-white p-3 sm:grid-cols-[1fr_1fr_1fr_auto]"
                                >
                                    <Field
                                        label="Sheet column"
                                        required
                                        value={mapping.column}
                                        placeholder="Full Name"
                                        onChange={(next) => setMapping(index, { column: next })}
                                        list="google-sheet-columns"
                                    />
                                    <InputSelect
                                        label="CRM lead field"
                                        required
                                        value={mapping.field}
                                        options={fieldOptions}
                                        onChange={(next) => setMapping(index, { field: next })}
                                    />
                                    {mapping.field === "custom" ? (
                                        <Field
                                            label="Custom field key"
                                            required
                                            value={mapping.custom_key}
                                            placeholder="travel_date"
                                            onChange={(next) =>
                                                setMapping(index, { custom_key: toKey(next) })
                                            }
                                        />
                                    ) : (
                                        <span />
                                    )}
                                    <button
                                        type="button"
                                        title="Remove this mapping"
                                        className="h-11 rounded-lg px-3 text-sm font-semibold text-rose-600 hover:bg-rose-50"
                                        onClick={() =>
                                            set(
                                                "field_mappings",
                                                form.field_mappings.filter(
                                                    (_, position) => position !== index
                                                )
                                            )
                                        }
                                    >
                                        Remove
                                    </button>
                                </div>
                            ))}
                        </div>
                    ) : null}
                </section>

                <section className="grid gap-4 sm:grid-cols-2">
                    <Field
                        label="Lead source"
                        value={form.lead_source}
                        placeholder={meta.default_lead_source || "Google Sheets"}
                        onChange={(next) => set("lead_source", next)}
                    />
                    <Field
                        label="Lead status"
                        value={form.lead_status}
                        placeholder="CRM default status"
                        onChange={(next) => set("lead_status", next)}
                    />
                    <InputSelect
                        label="Default priority"
                        value={form.lead_priority}
                        placeholder="CRM default priority"
                        options={(meta.priorities || []).map((priority) => ({
                            value: priority,
                            label: titleCase(priority),
                        }))}
                        onChange={(next) => set("lead_priority", next)}
                    />
                    <label className="text-sm font-medium text-slate-700">
                        Assign leads to
                        <StaffSelect
                            value={form.assigned_to}
                            initialStaff={value.assignee}
                            onChange={(next) => set("assigned_to", next)}
                            className="mt-1.5"
                        />
                    </label>
                </section>

                <section className="grid gap-3 sm:grid-cols-3">
                    {[
                        ["is_active", "Connection active"],
                        ["store_unmapped_columns", "Save unmapped columns as custom fields"],
                        ["skip_duplicate_phone", "Skip rows whose phone already has a lead"],
                    ].map(([key, label]) => (
                        <div
                            key={key}
                            className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3"
                        >
                            <span className="text-sm font-medium text-slate-700">{label}</span>
                            <ToggleButton
                                isActive={Boolean(form[key])}
                                onClick={(next) => set(key, next)}
                                tooltip={false}
                                size="sm"
                            />
                        </div>
                    ))}
                </section>
            </div>
        </CommonModal>
    );
}

export function newConnection() {
    return { ...emptyConnection, detected_columns: [] };
}

function toKey(value = "") {
    return String(value)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "")
        .slice(0, 64);
}
