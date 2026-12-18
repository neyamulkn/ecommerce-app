import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, BriefcaseBusiness, CalendarClock, CircleSlash2, ClipboardList, FileText, MoreHorizontal, NotebookText, Pencil, Phone, ReceiptText, RefreshCw, UserCheck } from "lucide-react";
import { useLocation, useNavigate, useParams } from "react-router-dom";

import { Button } from "@backend/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@backend/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@backend/components/ui/tabs";
import useCan from "@backend/hooks/useCan";
import SalesDocumentsTab from "@backend/components/finance/SalesDocumentsTab";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { openFormModal } from "@backend/modal/ModalFormProvider";
import { toastNotify } from "@backend/utils/toast";
import { CrmStatusBadge } from "../../components/common/CrmBadges";
import { openLeadConversionModal, openLeadLostModal } from "../../components/leads/leadOutcomeModals";
import LeadDetailsSkeleton from "./components/lead-details/LeadDetailsSkeleton";
import LeadDocumentsTab from "./components/lead-details/LeadDocumentsTab";
import LeadFollowUpsTab from "./components/lead-details/LeadFollowUpsTab";
import LeadNotesTab from "./components/lead-details/LeadNotesTab";
import LeadOverviewTab from "./components/lead-details/LeadOverviewTab";
import LeadTasksTab from "./components/lead-details/LeadTasksTab";
import LeadTimelineTab from "./components/lead-details/LeadTimelineTab";
import { permissionsFor } from "./components/lead-details/leadDetailHelpers.jsx";
import { leadFormFields } from "./CRMLeads";
import { crmMetaScopes, crmService } from "../../services/crmService";
import { buildCrmOptions, initialFormData, normalizePayload } from "../../utils/crmFormHelpers";
import { confirmDuplicateLeadIfNeeded } from "../../utils/leadDuplicateChecks";

const baseTabItems = [
    { key: "overview", label: "Overview", icon: BriefcaseBusiness },
    { key: "follow-ups", label: "Follow-ups", icon: Phone },
    { key: "tasks", label: "Tasks", icon: ClipboardList },
    { key: "sales-documents", label: "Proposals & Quotations", icon: ReceiptText },
    { key: "documents", label: "Documents", icon: FileText },
    { key: "notes", label: "Notes", icon: NotebookText },
    { key: "timeline", label: "Timeline", icon: CalendarClock },
];

export default function CRMLeadDetails() {
    const { id } = useParams();
    const navigate = useNavigate();
    const location = useLocation();
    // The Leads list passes its filtered URL so "Back" returns to the same filters and page.
    const backToLeads = String(location.state?.backTo || "").startsWith("/admin/crm/leads")
        ? location.state.backTo
        : "/admin/crm/leads";
    const can = useCan();
    const confirmModal = useConfirmAlertModalHook();
    const [profile, setProfile] = useState(null);
    const [meta, setMeta] = useState({});
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState("overview");
    const [quickAdd, setQuickAdd] = useState({ tab: null, token: 0 });

    const lead = profile?.lead || {};
    const related = profile?.related || {};
    const analytics = profile?.analytics || {};
    const readOnly = Boolean(profile?.access?.read_only);
    const options = useMemo(() => buildCrmOptions(meta), [meta]);
    const canViewFollowUps = can("crm-follow-ups");
    const canViewNotes = can("crm-notes");
    const canViewDocuments = can("crm-documents");
    const canViewSalesDocuments = can("proposals") || can("quotations");
    const taskManagementEnabled = (meta.enabled_modules || []).includes("task-management") && can("task-management-tasks");
    const tabItems = useMemo(
        () => baseTabItems.filter((tab) => {
            if (readOnly && !["overview", "follow-ups"].includes(tab.key)) {
                return false;
            }

            return ({
                "follow-ups": canViewFollowUps,
                tasks: taskManagementEnabled,
                "sales-documents": canViewSalesDocuments,
                documents: canViewDocuments,
                notes: canViewNotes,
            })[tab.key] ?? true;
        }),
        [canViewDocuments, canViewFollowUps, canViewNotes, canViewSalesDocuments, readOnly, taskManagementEnabled]
    );
    const leadConverted = Boolean(lead.converted_at);
    const canConvertLead = !readOnly && can("crm-leads-convert") && !leadConverted && lead.status !== "lost";
    const canEditLead = !readOnly && can("crm-leads-edit") && !leadConverted;
    const canMarkLost = !readOnly && can("crm-leads-edit") && !leadConverted && lead.status !== "lost";
    const canReopenLead = !readOnly && can("crm-leads-edit") && lead.status === "lost";
    const canOpenCustomer = !readOnly && Boolean(lead.customer_id) && (can("customers") || can("crm-customers"));
    const hasLeadActions = canConvertLead || canEditLead || canMarkLost || canReopenLead || canOpenCustomer;
    const tabCounts = useMemo(() => ({
        "follow-ups": analytics.follow_up_count,
        tasks: taskManagementEnabled ? analytics.task_count : undefined,
        "sales-documents": (related.proposals?.length || 0) + (related.quotations?.length || 0),
        documents: analytics.document_count,
        notes: analytics.note_count,
    }), [analytics, related.proposals, related.quotations, taskManagementEnabled]);
    const quickAddPermissions = useMemo(() => {
        const followUpPermissions = permissionsFor(can, "follow-ups");

        return {
            "follow-ups": canViewFollowUps
                ? { ...followUpPermissions, create: !readOnly && followUpPermissions.create }
                : {},
            tasks: !readOnly && taskManagementEnabled ? permissionsFor(can, "tasks", "task-management") : {},
        };
    }, [can, canViewFollowUps, readOnly, taskManagementEnabled]);

    const load = () => {
        setLoading(true);
        Promise.all([crmService.leadDetails(id), crmService.meta(crmMetaScopes.leadDetails)])
            .then(async ([details, metaResponse]) => {
                let nextMeta = metaResponse.data?.data || {};

                if ((nextMeta.enabled_modules || []).includes("task-management") && can("task-management-tasks")) {
                    const taskMetaResponse = await crmService.taskMeta();
                    const taskMeta = taskMetaResponse.data?.data || {};

                    nextMeta = {
                        ...nextMeta,
                        staff: taskMeta.staff || nextMeta.staff || [],
                        static: {
                            ...(nextMeta.static || {}),
                            task_statuses: taskMeta.static?.task_statuses || [],
                        },
                        setting_options: {
                            ...(nextMeta.setting_options || {}),
                            task_statuses: taskMeta.setting_options?.task_statuses || [],
                        },
                    };
                }

                setProfile(details.data?.data || null);
                setMeta(nextMeta);
            })
            .catch((error) => toastNotify.error(error.response?.data?.message || "Failed to load lead details"))
            .finally(() => setLoading(false));
    };

    useEffect(() => {
        load();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id]);

    const openQuickAdd = (tabKey) => {
        setActiveTab(tabKey);
        setQuickAdd({ tab: tabKey, token: Date.now() });
    };

    const openLeadEdit = () => {
        openFormModal({
            mode: "edit",
            title: "Edit Lead",
            buttonName: "Save Changes",
            maxWidth: "w-[min(768px,calc(100vw-2rem))]",
            formColumns: 2,
            initialData: initialFormData(leadFormFields(options, lead.status), lead),
            fields: leadFormFields(options, lead.status),
            onSubmit: async ({ inputValues }) => {
                const payload = normalizePayload("leads", inputValues);
                const canContinue = await confirmDuplicateLeadIfNeeded({ ...payload, id: lead.id }, confirmModal);

                if (!canContinue) {
                    toastNotify.info("Lead save cancelled. Review the existing matching record first.");
                    throw new Error("Duplicate lead save cancelled.");
                }

                const response = await crmService.update("leads", lead.id, payload);
                toastNotify.success(response.data?.message || "Lead updated.");
                load();
                return response;
            },
        });
    };

    const openConvertedCustomer = () => {
        if (!lead.customer_id) {
            return;
        }

        if (can("customers")) {
            navigate(`/admin/customers/${lead.customer_id}/profile`);
            return;
        }

        if (can("crm-customers")) {
            navigate("/admin/crm/customers");
        }
    };

    const openConvertModal = () => {
        openLeadConversionModal({
            lead,
            confirmModal,
            staffOptions: options.assigned_to,
            onConverted: async (customer) => {
                load();

                if (customer?.id && can("customers")) {
                    navigate("/admin/customers/" + customer.id + "/profile");
                } else if (can("crm-customers")) {
                    navigate("/admin/crm/customers");
                }
            },
        });
    };

    const openLostModal = () => {
        openLeadLostModal({
            lead,
            onLost: load,
        });
    };
    const reopenLead = async () => {
        const confirmed = await confirmModal.configAlertModal({
            title: "Reopen Lead?",
            message: "Move this lead back to New? The previous lost reason will be cleared.",
            type: "warning",
            confirmText: "Reopen Lead",
            cancelText: "Cancel",
        });

        if (!confirmed) {
            return;
        }

        try {
            const response = await crmService.update("leads", lead.id, { status: "new" });
            toastNotify.success(response.data?.message || "Lead reopened.");
            load();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to reopen lead.");
        } finally {
            confirmModal.handleAlertClose();
        }
    };
    if (loading && !profile) {
        return <LeadDetailsSkeleton />;
    }

    return (
        <>
            <div className="space-y-5 p-4 md:p-6">
                <section className="rounded-xl border border-slate-200 bg-gradient-to-br from-white via-white to-slate-50 p-4 shadow-sm md:p-5">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex min-w-0 items-start gap-3 md:items-center">
                        <Button type="button" variant="outline" size="icon" title="Back to leads" className="shrink-0" onClick={() => navigate(backToLeads)}>
                            <ArrowLeft className="size-4" />
                        </Button>
                        <div className="hidden size-11 shrink-0 items-center justify-center rounded-xl border border-sky-100 bg-sky-50 text-sky-700 sm:flex">
                            <BriefcaseBusiness className="size-5" />
                        </div>
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <h1 className="truncate text-2xl font-semibold text-foreground">{lead.name || "Lead Details"}</h1>
                                <CrmStatusBadge entity="leads" value={lead.status} meta={meta} />
                            </div>
                            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                                <span className="font-medium text-slate-600">{lead.lead_code}</span>
                                {lead.company_name ? <><span className="text-slate-300">•</span><span>{lead.company_name}</span></> : null}
                                {lead.email ? <><span className="text-slate-300">•</span><span className="max-w-64 truncate">{lead.email}</span></> : null}
                            </div>
                        </div>
                    </div>
                    <div className="hidden flex-wrap gap-2 sm:flex lg:justify-end">
                        {canConvertLead ? <Button type="button" title="Convert lead to customer" onClick={openConvertModal}>
                            <UserCheck className="size-4" />
                            Convert
                        </Button> : null}
                        {canEditLead ? <Button type="button" variant="outline" title="Edit lead" onClick={openLeadEdit}>
                            <Pencil className="size-4" />
                            Edit Lead
                        </Button> : null}
                        {canMarkLost ? <Button type="button" variant="outline" className="border-rose-200 text-rose-700 hover:bg-rose-50 hover:text-rose-800" title="Mark lead as lost" onClick={openLostModal}>
                            <CircleSlash2 className="size-4" />
                            Mark Lost
                        </Button> : null}
                        {canReopenLead ? <Button type="button" variant="outline" title="Reopen lost lead" onClick={reopenLead}>
                            <RefreshCw className="size-4" />
                            Reopen Lead
                        </Button> : null}
                        {canOpenCustomer ? <Button type="button" title="Open converted customer" onClick={openConvertedCustomer}>
                            <UserCheck className="size-4" />
                            Open Customer
                        </Button> : null}
                    </div>
                    {hasLeadActions ? (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button type="button" variant="outline" className="w-full justify-center sm:hidden" title="Lead actions">
                                    <MoreHorizontal className="size-4" />
                                    Actions
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-52">
                                {canConvertLead ? <DropdownMenuItem onSelect={openConvertModal}><UserCheck className="size-4" />Convert to Customer</DropdownMenuItem> : null}
                                {canEditLead ? <DropdownMenuItem onSelect={openLeadEdit}><Pencil className="size-4" />Edit Lead</DropdownMenuItem> : null}
                                {canMarkLost ? <DropdownMenuItem onSelect={openLostModal} className="text-rose-700 focus:text-rose-700"><CircleSlash2 className="size-4" />Mark Lost</DropdownMenuItem> : null}
                                {canReopenLead ? <DropdownMenuItem onSelect={reopenLead}><RefreshCw className="size-4" />Reopen Lead</DropdownMenuItem> : null}
                                {canOpenCustomer ? <DropdownMenuItem onSelect={openConvertedCustomer}><UserCheck className="size-4" />Open Customer</DropdownMenuItem> : null}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    ) : null}
                    </div>
                </section>

                {readOnly ? (
                    <div className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-800">
                        This lead is read-only for you. You can view its overview and manage only the follow-ups assigned to you.
                    </div>
                ) : null}

                <Tabs value={activeTab} onValueChange={setActiveTab} className="gap-4">
                    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm">
                        <TabsList className="h-auto min-w-max justify-start gap-1 bg-transparent p-0">
                            {tabItems.map((tab) => {
                                const Icon = tab.icon;

                                return (
                                    <TabsTrigger
                                        key={tab.key}
                                        value={tab.key}
                                        className="group h-10 gap-2 rounded-lg border border-transparent px-3 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-950 data-[state=active]:border-sky-100 data-[state=active]:bg-sky-50 data-[state=active]:text-sky-700 data-[state=active]:shadow-none"
                                        title={tab.label}
                                    >
                                        <Icon className="size-4" />
                                        <span>{tab.label}</span>
                                        {Number(tabCounts[tab.key] || 0) > 0 ? <span className="min-w-5 rounded-full bg-slate-100 px-1.5 py-0.5 text-center text-[10px] font-semibold text-slate-600 group-data-[state=active]:bg-sky-100 group-data-[state=active]:text-sky-700">{tabCounts[tab.key]}</span> : null}
                                    </TabsTrigger>
                                );
                            })}
                        </TabsList>
                    </div>

                    <TabsContent value="overview">
                        <LeadOverviewTab
                            lead={lead}
                            analytics={analytics}
                            related={related}
                            meta={meta}
                            permissions={quickAddPermissions}
                            visibility={{
                                followUps: canViewFollowUps,
                                tasks: taskManagementEnabled,
                                salesDocuments: canViewSalesDocuments,
                                documents: canViewDocuments,
                                notes: canViewNotes,
                            }}
                            onAdd={openQuickAdd}
                        />
                    </TabsContent>


                    {canViewFollowUps ? <TabsContent value="follow-ups">
                        <LeadFollowUpsTab
                            lead={lead}
                            rows={related.follow_ups || []}
                            meta={meta}
                            options={options}
                            onChanged={load}
                            autoOpenCreate={quickAdd.tab === "follow-ups" ? quickAdd.token : null}
                            readOnly={readOnly}
                        />
                    </TabsContent> : null}
                    {taskManagementEnabled ? (
                        <TabsContent value="tasks">
                            <LeadTasksTab
                                lead={lead}
                                rows={related.tasks || []}
                                meta={meta}
                                options={options}
                                onChanged={load}
                                autoOpenCreate={quickAdd.tab === "tasks" ? quickAdd.token : null}
                            />
                        </TabsContent>
                    ) : null}
                    {canViewSalesDocuments ? <SalesDocumentsTab
                        sourceType="lead"
                        sourceId={lead.id}
                        proposals={related.proposals || []}
                        quotations={related.quotations || []}
                    /> : null}
                    {canViewDocuments ? <TabsContent value="documents">
                        <LeadDocumentsTab lead={lead} rows={related.documents || []} options={options} onChanged={load} />
                    </TabsContent> : null}
                    {canViewNotes ? <TabsContent value="notes">
                        <LeadNotesTab lead={lead} rows={related.notes || []} onChanged={load} />
                    </TabsContent> : null}
                    <TabsContent value="timeline">
                        <LeadTimelineTab items={profile?.activity_timeline || []} transfers={related.transfers || []} />
                    </TabsContent>
                </Tabs>
            </div>

            <ConfirmAlertModal
                alertModalContent={confirmModal.alertModalContent}
                handleAlertConfirm={confirmModal.handleAlertConfirm}
                handleAlertClose={confirmModal.handleAlertClose}
            />
        </>
    );
}
