import { LayoutTemplate } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import DataTable, { DataTableCell, DataTableRow } from "@backend/components/table/DataTable";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { TableEditButton } from "@backend/components/ui/buttons";
import detailsTemplateService from "@backend/services/detailsTemplateService";
import { formatDateTime as formatAdminDateTime } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

const INITIAL_FILTERS = {
    search: "",
    status: "",
    kind: "details",
    per_page: 15,
};

const formatDate = (value) => {
    if (!value) return "Not saved";

    return formatAdminDateTime(value);
};

export default function DetailsTemplateList() {
    const navigate = useNavigate();
    const [templates, setTemplates] = useState([]);
    const [meta, setMeta] = useState({});
    const [loading, setLoading] = useState(true);
    const [filters, setFilters] = useState(INITIAL_FILTERS);
    const [appliedFilters, setAppliedFilters] = useState(INITIAL_FILTERS);
    const [page, setPage] = useState(1);

    const loadTemplates = useCallback(async () => {
        setLoading(true);

        try {
            const result = await detailsTemplateService.list({
                ...appliedFilters,
                search: appliedFilters.search || undefined,
                status: appliedFilters.status || undefined,
                page,
            });

            setTemplates(result.items || []);
            setMeta(result.meta || {});
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to load details templates.");
        } finally {
            setLoading(false);
        }
    }, [appliedFilters, page]);

    useEffect(() => {
        loadTemplates();
    }, [loadTemplates]);

    const applyFilters = (nextFilters = filters) => {
        setAppliedFilters({ ...nextFilters });
        setPage(1);
    };

    const resetFilters = () => {
        setFilters(INITIAL_FILTERS);
        setAppliedFilters(INITIAL_FILTERS);
        setPage(1);
    };

    return (
        <div className="space-y-4">
            <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                    <div className="flex items-center gap-2">
                        <LayoutTemplate className="text-cPrimary600" size={22} />
                        <h1 className="text-2xl font-semibold text-cGray900 dark:text-white">
                            Details Templates
                        </h1>
                    </div>
                    <p className="mt-1 text-sm text-cTextLightGray">
                        Manage the shared details-page layout for each installed module.
                    </p>
                </div>
            </header>

            <DataTableFilters
                variant="dropdown"
                fields={[
                    {
                        name: "search",
                        type: "search",
                        placeholder: "Search templates or modules...",
                        showInToolbar: true,
                    },
                    {
                        name: "status",
                        type: "select",
                        label: "Status",
                        placeholder: "All Statuses",
                        options: [
                            { value: "active", label: "Active" },
                            { value: "inactive", label: "Inactive" },
                        ],
                    },
                    {
                        name: "kind",
                        type: "select",
                        label: "Template Type",
                        options: [
                            { value: "details", label: "Details Templates" },
                            { value: "layout", label: "Footer Layout" },
                        ],
                    },
                ]}
                filters={filters}
                setFilters={setFilters}
                manual={false}
                debounceMs={400}
                onSearch={applyFilters}
                onReset={resetFilters}
                title="Template List"
            />

            <DataTable
                columns={[
                    { label: "Template", width: "260px" },
                    { label: "Module", width: "150px" },
                    { label: "Page Context", width: "190px" },
                    { label: "Sections", width: "110px" },
                    { label: "Status", width: "120px" },
                    { label: "Last Saved", width: "190px" },
                    {
                        label: "Actions",
                        width: "120px",
                        className: "text-center",
                    },
                ]}
                data={templates}
                loading={loading}
                notFoundMessage="No details templates are registered."
                renderRow={(template) => (
                    <DataTableRow key={template.id}>
                        <DataTableCell>
                            <p className="font-semibold text-cGray900 dark:text-white">
                                {template.name}
                            </p>
                        </DataTableCell>
                        <DataTableCell>{template.module}</DataTableCell>
                        <DataTableCell>
                            <code className="rounded bg-cGray50 px-2 py-1 text-xs text-cGray600 dark:bg-cDarkGray dark:text-cGray300">
                                {template.context}
                            </code>
                        </DataTableCell>
                        <DataTableCell>{template.sections_count} shared</DataTableCell>
                        <DataTableCell>
                            <span
                                className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                                    template.status === "active"
                                        ? "bg-emerald-50 text-emerald-700"
                                        : "bg-slate-100 text-slate-600"
                                }`}
                            >
                                {template.status === "active" ? "Active" : "Inactive"}
                            </span>
                        </DataTableCell>
                        <DataTableCell className="text-cTextLightGray">
                            {formatDate(template.published_at)}
                        </DataTableCell>
                        <DataTableCell className="text-center">
                            <TableEditButton
                                title={`Edit ${template.name}`}
                                onClick={() =>
                                    navigate(
                                        `/admin/template-builder/${encodeURIComponent(template.context)}`
                                    )
                                }
                            >
                                Edit
                            </TableEditButton>
                        </DataTableCell>
                    </DataTableRow>
                )}
            />

            <DataTablePagination
                meta={meta}
                page={page}
                setPage={setPage}
                loading={loading}
                perPage={appliedFilters.per_page}
                onPerPageChange={(value) => {
                    const nextFilters = {
                        ...filters,
                        per_page: Number(value),
                    };
                    setFilters(nextFilters);
                    setAppliedFilters(nextFilters);
                    setPage(1);
                }}
                className="rounded-b-lg border border-t-0 bg-white"
            />
        </div>
    );
}
