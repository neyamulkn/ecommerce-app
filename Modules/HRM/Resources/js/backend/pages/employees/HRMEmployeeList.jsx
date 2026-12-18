import { ChevronDown, Download, Edit, FileSpreadsheet, RefreshCcw, Trash2, Upload, UserRound, UserX } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import Avatar from "@backend/components/common/Avatar";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import { AddButton, TableViewButton } from "@backend/components/ui/buttons";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@backend/components/ui/table";
import DynamicIcon from "@backend/helpers/DynamicIcon";
import useCan from "@backend/hooks/useCan";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { formatDate } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

import { downloadCsvResponse } from "./components/employeeCsvDownload";
import EmployeeImportModal from "./components/EmployeeImportModal";
import useEmployeeLifecycleActions from "./components/useEmployeeLifecycleActions";
import { Card, EmptyState, PageHeader } from "../../components/PageChrome";
import { employeeStatusStyle, EMPLOYEE_STATUSES, hrmService } from "../../services/hrmService";

export default function HRMEmployeeList() {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const can = useCan();
    const confirmModal = useConfirmAlertModalHook();

    const [employees, setEmployees] = useState([]);
    const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0, from: 0, to: 0 });
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [exporting, setExporting] = useState(false);
    const [templateDownloading, setTemplateDownloading] = useState(false);
    const [importOpen, setImportOpen] = useState(false);
    const [filters, setFilters] = useState(() => defaultFilters(searchParams));
    const [lookups, setLookups] = useState({ departments: [], designations: [], branches: [], employmentTypes: [] });

    useEffect(() => {
        Promise.all([
            hrmService.departments.list(),
            hrmService.designations.list(),
            hrmService.branches.list(),
            hrmService.employmentTypes.list(),
        ]).then(([departments, designations, branches, employmentTypes]) => {
            setLookups({
                departments: departments.data?.data || [],
                designations: designations.data?.data || [],
                branches: branches.data?.data || [],
                employmentTypes: employmentTypes.data?.data || [],
            });
        }).catch(() => {});
    }, []);

    const filterFields = useMemo(() => buildFilterFields(lookups), [lookups]);

    const fetchEmployees = async (nextPage = page, nextFilters = filters) => {
        setLoading(true);
        try {
            const response = await hrmService.employees.list({
                page: nextPage,
                per_page: nextFilters.per_page || undefined,
                search: nextFilters.search || undefined,
                department_id: nextFilters.department_id || undefined,
                designation_id: nextFilters.designation_id || undefined,
                branch_id: nextFilters.branch_id || undefined,
                employment_type_id: nextFilters.employment_type_id || undefined,
                status: nextFilters.status || undefined,
                login_access: nextFilters.login_access || undefined,
            });

            setEmployees(response.data?.data || []);
            setMeta({
                current_page: response.data?.current_page || 1,
                last_page: response.data?.last_page || 1,
                total: response.data?.total || 0,
                from: response.data?.from || 0,
                to: response.data?.to || 0,
            });
            setPage(response.data?.current_page || 1);
        } catch (error) {
            console.error(error);
            toastNotify.error("Failed to load employees");
        } finally {
            setLoading(false);
        }
    };

    const lifecycle = useEmployeeLifecycleActions({
        onChanged: () => fetchEmployees(page, filters),
    });

    useEffect(() => {
        fetchEmployees(page, filters);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page]);

    const submitSearch = (nextFilters = filters) => {
        if (page === 1) {
            fetchEmployees(1, nextFilters);
            return;
        }
        setPage(1);
    };

    const resetFilters = () => {
        const nextFilters = defaultFilters();
        setFilters(nextFilters);
        if (page === 1) {
            fetchEmployees(1, nextFilters);
            return;
        }
        setPage(1);
    };

    const changePerPage = (nextPerPage) => {
        const nextFilters = { ...filters, per_page: Number(nextPerPage) || 10 };
        setFilters(nextFilters);
        if (page === 1) {
            fetchEmployees(1, nextFilters);
            return;
        }
        setPage(1);
    };

    const getDeleteTargetPage = () => (employees.length === 1 && meta.current_page > 1 ? meta.current_page - 1 : meta.current_page);

    const deleteEmployee = async (employee) => {
        const confirmed = await confirmModal.configAlertModal({
            title: "Remove Employee",
            message: `Are you sure you want to remove "${employee.name}"? This does not delete their staff login account.`,
            type: "danger",
            confirmText: "Yes, Remove",
            cancelText: "Cancel",
        });

        if (!confirmed) return;

        try {
            await hrmService.employees.destroy(employee.id);
            const targetPage = getDeleteTargetPage();
            if (targetPage !== page) {
                setPage(targetPage);
            } else {
                await fetchEmployees(targetPage, filters);
            }
            toastNotify.success("Employee removed successfully");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Delete failed");
        }
        confirmModal.handleAlertClose();
    };

    const exportEmployees = async () => {
        setExporting(true);
        try {
            const response = await hrmService.employees.exportCsv(filters);
            downloadCsvResponse(response, "employees.csv");
            toastNotify.success("Employee CSV downloaded");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Employee export failed");
        } finally {
            setExporting(false);
        }
    };

    const downloadTemplate = async () => {
        setTemplateDownloading(true);
        try {
            const response = await hrmService.employees.importTemplate();
            downloadCsvResponse(response, "employee-import-template.xlsx");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Could not download the CSV template");
        } finally {
            setTemplateDownloading(false);
        }
    };

    const refreshAfterImport = async () => {
        if (page !== 1) {
            setPage(1);
            return;
        }

        await fetchEmployees(1, filters);
    };

    return (
        <div className="space-y-5">
            <PageHeader
                title="Employees"
                description="Manage employee profiles, employment details, and staff access"
                actions={(
                    <>
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="outline" disabled={exporting || templateDownloading}>
                                    <FileSpreadsheet size={16} /> Import / Export <ChevronDown size={14} />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="min-w-56">
                                {can("hrm-employees-create") ? (
                                    <DropdownMenuItem onClick={() => setImportOpen(true)}>
                                        <Upload size={16} /> Import Employees
                                    </DropdownMenuItem>
                                ) : null}
                                <DropdownMenuItem onClick={downloadTemplate}>
                                    <Download size={16} /> Download Excel Template
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={exportEmployees}>
                                    <Download size={16} /> {exporting ? "Exporting..." : "Export Current List"}
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                        <Button onClick={() => navigate("/admin/hrm/employees/create")}>Add Employee</Button>
                    </>
                )}
            />

            <DataTableFilters
                title="Employee List"
                variant="dropdown"
                fields={filterFields}
                filters={filters}
                setFilters={setFilters}
                manual={false}
                onSearch={submitSearch}
                onReset={resetFilters}
                debounceMs={500}
                className="[&+div]:!mt-0"
            />

            <Card className="overflow-hidden rounded-b-xl rounded-t-none">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Employee</TableHead>
                            <TableHead>Employee ID</TableHead>
                            <TableHead>Designation</TableHead>
                            <TableHead>Employment Type</TableHead>
                            <TableHead>Joining Date</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Login Access</TableHead>
                            <TableHead>Actions</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {loading ? (
                            <TableRow>
                                <TableCell colSpan={8} className="py-8 text-center text-gray-500">Loading employees...</TableCell>
                            </TableRow>
                        ) : employees.length ? (
                            employees.map((employee) => (
                                <TableRow key={employee.id} className="transition hover:bg-slate-50">
                                    <TableCell className="font-medium">
                                        <div className="flex items-center gap-3">
                                            <Avatar name={employee.name} imageUrl={employee.photo_url} size="md" />
                                            <div className="min-w-0">
                                                <Link to={`/admin/hrm/employees/${employee.id}`} className="block truncate text-slate-900 transition hover:text-cPrimary600">
                                                    {employee.name}
                                                </Link>
                                                <span className="text-xs text-slate-400">{employee.department?.name || "No department"}</span>
                                            </div>
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-slate-500">{employee.employee_number}</TableCell>
                                    <TableCell>{employee.designation?.name || "-"}</TableCell>
                                    <TableCell>
                                        {employee.employment_type?.name ? (
                                            <span className="inline-flex rounded-full bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-700">
                                                {employee.employment_type.name}
                                            </span>
                                        ) : "-"}
                                    </TableCell>
                                    <TableCell className="text-slate-500">{formatDate(employee.joining_date)}</TableCell>
                                    <TableCell>
                                        <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${employeeStatusStyle(employee.status)}`}>
                                            {EMPLOYEE_STATUSES.find((s) => s.value === employee.status)?.label || employee.status}
                                        </span>
                                    </TableCell>
                                    <TableCell>
                                        <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${employee.user_id ? "bg-blue-50 text-blue-700" : "bg-slate-100 text-slate-600"}`}>
                                            {employee.user_id ? "Linked" : "No Login"}
                                        </span>
                                    </TableCell>
                                    <TableCell className="w-10 text-right">
                                        <div className="flex items-center justify-end gap-1.5">
                                            <Link to={`/admin/hrm/employees/${employee.id}`}>
                                                <TableViewButton>View</TableViewButton>
                                            </Link>
                                            <DropdownMenu modal={false}>
                                                <DropdownMenuTrigger asChild>
                                                    <Button variant="ghost" size="icon" title="More actions" className="size-9 items-center justify-center rounded-md bg-gray-100 hover:bg-gray-200 hover:text-blue-800">
                                                        <DynamicIcon name="MoreVerticalIcon" size={16} />
                                                    </Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end" className="min-w-40">
                                                    <DropdownMenuItem onClick={() => navigate(`/admin/hrm/employees/${employee.id}/edit`)}>
                                                        <Edit size={16} /> Edit
                                                    </DropdownMenuItem>
                                                    {["resigned", "terminated", "inactive"].includes(employee.status) && can("hrm-employees-edit") ? (
                                                        <DropdownMenuItem onClick={() => lifecycle.reactivate(employee)}>
                                                            <RefreshCcw size={16} /> Reactivate
                                                        </DropdownMenuItem>
                                                    ) : !["resigned", "terminated", "inactive"].includes(employee.status) && can("hrm-employees-resign") ? (
                                                        <DropdownMenuItem className="text-red-600 focus:text-red-600" onClick={() => lifecycle.openEndEmployment(employee)}>
                                                            <UserX className="text-red-600" size={16} /> End Employment
                                                        </DropdownMenuItem>
                                                    ) : null}
                                                    <DropdownMenuItem
                                                        className="text-red-600 focus:text-red-600"
                                                        onClick={() => deleteEmployee(employee)}
                                                    >
                                                        <Trash2 className="text-red-600" size={14} /> Remove
                                                    </DropdownMenuItem>
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ))
                        ) : (
                            <TableRow>
                                <TableCell colSpan={8} className="p-0">
                                    <EmptyState
                                        icon={UserRound}
                                        title="No employees found"
                                        description="Try adjusting your filters, or add your first employee to get started."
                                        action={<AddButton onClick={() => navigate("/admin/hrm/employees/create")}>Add Employee</AddButton>}
                                    />
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>

                <DataTablePagination
                    meta={meta}
                    page={page}
                    setPage={setPage}
                    loading={loading}
                    perPage={filters.per_page}
                    onPerPageChange={changePerPage}
                />
            </Card>

            <ConfirmAlertModal
                alertModalContent={confirmModal.alertModalContent}
                handleAlertConfirm={confirmModal.handleAlertConfirm}
                handleAlertClose={confirmModal.handleAlertClose}
            />
            <ConfirmAlertModal {...lifecycle.confirmModalProps} />
            <EmployeeImportModal
                open={importOpen}
                onClose={() => setImportOpen(false)}
                onImported={refreshAfterImport}
            />
        </div>
    );
}

function defaultFilters(searchParams) {
    return {
        search: searchParams?.get("search") || "",
        department_id: searchParams?.get("department_id") || "",
        designation_id: searchParams?.get("designation_id") || "",
        branch_id: searchParams?.get("branch_id") || "",
        employment_type_id: searchParams?.get("employment_type_id") || "",
        status: searchParams?.get("status") || "",
        login_access: searchParams?.get("login_access") || "",
        per_page: 10,
    };
}

function buildFilterFields(lookups) {
    return [
        { name: "search", type: "search", placeholder: "Search by name, employee ID, phone, or email...", showInToolbar: true },
        ...(lookups.departments.length ? [{ name: "department_id", type: "select", placeholder: "All Departments", options: lookups.departments.map((d) => ({ value: String(d.id), label: d.name })) }] : []),
        { name: "designation_id", type: "select", placeholder: "All Designations", options: lookups.designations.map((d) => ({ value: String(d.id), label: d.name })) },
        ...(lookups.branches.length ? [{ name: "branch_id", type: "select", placeholder: "All Branches", options: lookups.branches.map((b) => ({ value: String(b.id), label: b.name })) }] : []),
        { name: "employment_type_id", type: "select", placeholder: "All Employment Types", options: lookups.employmentTypes.map((t) => ({ value: String(t.id), label: t.name })) },
        { name: "status", type: "select", placeholder: "All Status", options: EMPLOYEE_STATUSES },
        { name: "login_access", type: "select", placeholder: "All Login Access", options: [{ value: "linked", label: "Linked" }, { value: "none", label: "No Login" }] },
    ];
}
