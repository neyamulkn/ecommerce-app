import { BellRing, GitBranch, Layers3, LoaderCircle, Save, Scale, Settings2, ShieldCheck, SlidersHorizontal, UserCheck } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import TabsPage, { TabsContent } from "@/backend/components/tab/TabsPage";

import { Skeleton } from "@backend/components/skeletons/skeleton";
import { Button } from "@backend/components/ui/button";
import useCan from "@backend/hooks/useCan";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { toastNotify } from "@backend/utils/toast";

import CRMPipelineStageManager from "../components/settings/CRMPipelineStageManager";
import CRMSalesAutomationSettings from "../components/settings/CRMSalesAutomationSettings";
import CRMSettingOptionsManager from "../components/settings/CRMSettingOptionsManager";
import { NumberField, SelectField, SettingsCard, Toggle } from "../components/settings/CRMSettingsFields";
import {
    defaultStageForm,
    leadStages,
    nextSortOrder,
    setNestedValue,
    slugify,
    stagePayload,
} from "../components/settings/crmSettingsHelpers";
import { crmService } from "../services/crmService";

const FIRST_RESPONSE_ALERT_OPTIONS = [
    { key: 30, name: "After 30 minutes" },
    { key: 60, name: "After 1 hour (recommended)" },
    { key: 240, name: "After 4 hours" },
    { key: 1440, name: "After 1 day" },
];

export default function CRMSettings() {
    const can = useCan();
    const confirmModal = useConfirmAlertModalHook();
    const [settings, setSettings] = useState(null);
    const [savedSettings, setSavedSettings] = useState(null);
    const [loadError, setLoadError] = useState("");
    const [saveErrors, setSaveErrors] = useState([]);
    const [retryKey, setRetryKey] = useState(0);
    const [assignmentStaff, setAssignmentStaff] = useState([]);
    const [assignmentTeams, setAssignmentTeams] = useState([]);
    const [reminderChannels, setReminderChannels] = useState([]);
    const [pipelineStages, setPipelineStages] = useState([]);
    const [stageForm, setStageForm] = useState(defaultStageForm());
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [savingStage, setSavingStage] = useState("");
    const [editingStage, setEditingStage] = useState(null);
    const [activeTab, setActiveTab] = useState("defaults");
    const canEditSettings = can("crm-settings-edit");
    const hasChanges = JSON.stringify(settings) !== JSON.stringify(savedSettings);
    const activePipelineStages = useMemo(
        () => pipelineStages.filter((stage) => !isFixedOutcomeStage(stage)),
        [pipelineStages]
    );
    const fixedOutcomeStages = useMemo(
        () => pipelineStages.filter(isFixedOutcomeStage),
        [pipelineStages]
    );

    useEffect(() => {
        let alive = true;
        setLoading(true);
        setLoadError("");

        Promise.all([
            crmService.settings(),
            crmService.list("pipeline-stages", { per_page: 200 }),
        ])
            .then(([settingsResponse, stagesResponse]) => {
                if (!alive) {
                    return;
                }

                setSettings(settingsResponse.data?.data?.settings || {});
                setSavedSettings(settingsResponse.data?.data?.settings || {});
                setAssignmentStaff(settingsResponse.data?.data?.assignment_staff || []);
                setAssignmentTeams(settingsResponse.data?.data?.assignment_teams || []);
                setReminderChannels(settingsResponse.data?.data?.reminder_channels || []);
                setPipelineStages(leadStages(stagesResponse.data?.data?.items || []));
            })
            .catch((error) => {
                if (alive) {
                    setLoadError(error.response?.data?.message || "Failed to load CRM settings.");
                }
            })
            .finally(() => {
                if (alive) {
                    setLoading(false);
                }
            });

        return () => {
            alive = false;
        };
    }, [retryKey]);

    useEffect(() => {
        if (!hasChanges) return;
        const warnBeforeLeaving = (event) => {
            event.preventDefault();
            event.returnValue = "";
        };
        window.addEventListener("beforeunload", warnBeforeLeaving);
        return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
    }, [hasChanges]);

    const updateAutoAssignment = (enabled) => {
        setSettings((current) => {
            const selectedIds = current?.automation?.eligible_staff_ids || [];
            const eligibleStaffIds = assignmentStaff.map((staff) => Number(staff.id));

            return {
                ...current,
                automation: {
                    ...current?.automation,
                    auto_assignment_enabled: enabled,
                    eligible_staff_ids: enabled && selectedIds.length === 0 ? eligibleStaffIds : selectedIds,
                },
            };
        });
    };

    const submit = async (event) => {
        event.preventDefault();
        if (saving || !hasChanges) return;

        if (!canEditSettings) {
            toastNotify.error("You do not have permission to edit CRM settings.");
            return;
        }

        setSaving(true);
        setSaveErrors([]);

        try {
            const response = await crmService.updateSettings(settings);
            setSettings(response.data?.data?.settings || settings);
            setSavedSettings(response.data?.data?.settings || settings);
            setAssignmentStaff(response.data?.data?.assignment_staff || assignmentStaff);
            setAssignmentTeams(response.data?.data?.assignment_teams || assignmentTeams);
            setReminderChannels(response.data?.data?.reminder_channels || reminderChannels);
            toastNotify.success(response.data?.message || "CRM settings saved.");
        } catch (error) {
            setSaveErrors(Object.values(error.response?.data?.errors || {}).flat());
            toastNotify.error(error.response?.data?.message || "Failed to save CRM settings");
        } finally {
            setSaving(false);
        }
    };

    const reloadStages = useCallback(async () => {
        const response = await crmService.list("pipeline-stages", { per_page: 200 });
        setPipelineStages(leadStages(response.data?.data?.items || []));
    }, []);

    const addStage = useCallback(async () => {
        if (savingStage) return;
        if (!canEditSettings) {
            toastNotify.error("You do not have permission to edit CRM settings.");
            return;
        }

        const name = String(stageForm.name || "").trim();

        if (!name) {
            toastNotify.error("Stage name is required.");
            return;
        }

        setSavingStage("create");

        try {
            const response = await crmService.create("pipeline-stages", stagePayload(stageForm, {
                key: slugify(name),
                name,
                sort_order: stageForm.sort_order || nextSortOrder(activePipelineStages),
                is_default: activePipelineStages.length === 0,
            }));

            setStageForm(defaultStageForm());
            await reloadStages();
            toastNotify.success(response.data?.message || "Pipeline stage added.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to add pipeline stage");
        } finally {
            setSavingStage("");
        }
    }, [activePipelineStages, canEditSettings, reloadStages, stageForm, savingStage]);

    const startEditStage = useCallback((stage) => {
        setEditingStage({
            id: stage.id,
            name: stage.name || "",
            color: stage.color || "",
            sort_order: stage.sort_order ?? 0,
            is_default: Boolean(stage.is_default),
            is_won: Boolean(stage.is_won),
            is_lost: Boolean(stage.is_lost),
            show_in_summary: Boolean(stage.show_in_summary),
        });
    }, []);

    const toggleStageSummary = useCallback(async (stage, showInSummary) => {
        if (!canEditSettings) {
            toastNotify.error("You do not have permission to edit CRM settings.");
            return;
        }

        const previousStages = pipelineStages;

        setPipelineStages((current) => current.map((item) => item.id === stage.id ? { ...item, show_in_summary: showInSummary } : item));
        setSavingStage(`summary:${stage.id}`);

        try {
            await crmService.update("pipeline-stages", stage.id, stagePayload(stage, {
                key: stage.key,
                name: stage.name,
                show_in_summary: showInSummary,
            }));
            toastNotify.success(showInSummary
                ? `"${stage.name}" card added to the Leads page.`
                : `"${stage.name}" card removed from the Leads page.`);
        } catch (error) {
            setPipelineStages(previousStages);
            toastNotify.error(error.response?.data?.message || "Failed to update the Leads page cards");
        } finally {
            setSavingStage("");
        }
    }, [canEditSettings, pipelineStages]);

    const saveStage = useCallback(async (stage) => {
        if (!canEditSettings) {
            toastNotify.error("You do not have permission to edit CRM settings.");
            return;
        }

        const name = String(editingStage?.name || "").trim();

        if (!name) {
            toastNotify.error("Stage name is required.");
            return;
        }

        setSavingStage(`stage:${stage.id}`);

        try {
            await crmService.update("pipeline-stages", stage.id, stagePayload(editingStage, {
                key: stage.key,
                name,
            }));
            setEditingStage(null);
            await reloadStages();
            toastNotify.success("Pipeline stage updated.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to update pipeline stage");
        } finally {
            setSavingStage("");
        }
    }, [canEditSettings, editingStage, reloadStages]);

    const reorderStages = useCallback(async (orderedStages) => {
        if (savingStage) return;
        if (!canEditSettings) {
            toastNotify.error("You do not have permission to edit CRM settings.");
            return;
        }

        const nextStages = orderedStages.map((stage, index) => ({
            ...stage,
            sort_order: index + 1,
        }));
        const previousStages = pipelineStages;

        setPipelineStages([...nextStages, ...fixedOutcomeStages]);
        setSavingStage("reorder");

        try {
            await crmService.reorderPipelineStages(nextStages.map((stage) => stage.id));
            toastNotify.success("Pipeline order saved.");
        } catch (error) {
            setPipelineStages(previousStages);
            toastNotify.error(error.response?.data?.message || "Failed to reorder pipeline stages");
        } finally {
            setSavingStage("");
        }
    }, [canEditSettings, fixedOutcomeStages, pipelineStages, savingStage]);

    const deleteStage = useCallback(async (stage) => {
        if (!canEditSettings) {
            toastNotify.error("You do not have permission to edit CRM settings.");
            return;
        }

        const confirmed = await confirmModal.configAlertModal({
            title: "Delete Pipeline Stage",
            message: `Delete "${stage.name}"? Leads using this status may need review.`,
            type: "danger",
            confirmText: "Delete",
            cancelText: "Cancel",
        });

        if (!confirmed) {
            return;
        }

        try {
            await crmService.remove("pipeline-stages", stage.id);
            await reloadStages();
            toastNotify.success("Pipeline stage deleted.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to delete pipeline stage");
        } finally {
            confirmModal.handleAlertClose();
        }
    }, [canEditSettings, confirmModal, reloadStages]);

    const cancelEditStage = useCallback(() => setEditingStage(null), []);

    if (loading) {
        return <CRMSettingsSkeleton />;
    }

    if (loadError || !settings) {
        return <SettingsLoadError message={loadError || "CRM settings are unavailable."} onRetry={() => setRetryKey((value) => value + 1)} />;
    }

    return (
        <CRMSettingOptionsManager canManage={canEditSettings}>
            {({ error: optionsError, loading: optionsLoading, optionsPanel, reloadOptions }) => {
                if (optionsLoading) {
                    return <CRMSettingsSkeleton />;
                }
                if (optionsError) {
                    return <SettingsLoadError message={optionsError} onRetry={() => reloadOptions({ showLoading: true })} />;
                }

                const crmSettingTabs = [
                    { value: "defaults", title: "General CRM settings", label: "General", icon: SlidersHorizontal },
                    { value: "pipeline", title: "Lead pipeline stages", label: "Lead Pipeline", icon: GitBranch },
                    { value: "options", title: "CRM dropdown options", label: "Dropdown Options", icon: Layers3 },
                ];

                return (
                    <>
                        <div className="space-y-4">
                            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                                    <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                                                <Settings2 className="size-5" />
                                            </span>
                                            <div>
                                                <h1 className="text-2xl font-semibold text-slate-950">CRM Settings</h1>
                                                <p className="mt-1 text-sm text-muted-foreground">Set up lead defaults, reminders, staff assignment, and dropdown options.</p>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="mt-5 grid gap-3 md:grid-cols-3">
                                    <SummaryTile label="Lead default" value={displayOptionName(activePipelineStages, settings.general?.default_lead_status)} />

                                    <SummaryTile label="Lead stages" value={`${activePipelineStages.length} configured`} />
                                    <SummaryTile label="Customer enquiries" value={settings.automation?.contact_form_leads_enabled ? "Automatic leads" : "Enquiries only"} />
                                </div>
                            </div>

                            {!canEditSettings ? <p className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">You can view these settings, but you do not have permission to change them.</p> : null}

                            <TabsPage
                                tabs={crmSettingTabs}
                                activeTab={activeTab}
                                setActiveTab={setActiveTab}
                                urlParam="tab"
                            >
                                <TabsContent value="defaults" className="space-y-4">
                                    <form id="crm-settings-form" className="space-y-4" onSubmit={submit}>
                                        <p className="text-sm text-slate-500">These defaults apply to new records. Existing leads and follow-ups are not changed.</p>
                                        {saveErrors.length > 0 ? <div role="alert" className="space-y-1 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{saveErrors.map((message, index) => <p key={index}>{message}</p>)}</div> : null}
                                        <fieldset disabled={!canEditSettings || saving} className="min-w-0">
                                        <div className="grid items-start gap-4 xl:grid-cols-12">
                                            <div className="space-y-4 xl:col-span-5">
                                                <SettingsCard title="Lead Defaults" description="Default behavior used when creating new leads.">
                                                    <SelectField label="Default Lead Status" value={settings.general?.default_lead_status} options={activePipelineStages} onChange={(value) => setNestedValue(setSettings, ["general", "default_lead_status"], value)} />
                                                    <SelectField
                                                        label="If a new lead is not contacted, alert the lead owner"
                                                        value={settings.automation?.first_response_alert_minutes}
                                                        options={FIRST_RESPONSE_ALERT_OPTIONS}
                                                        emptyLabel="Do not alert"
                                                        onChange={(value) => setNestedValue(setSettings, ["automation", "first_response_alert_minutes"], Number(value) || 0)}
                                                    />
                                                    <p className="text-xs leading-5 text-muted-foreground">If the lead is still not contacted after twice this time, managers are alerted too. Alerts appear in the notification bell.</p>
                                                </SettingsCard>

                                                <SettingsCard title="Follow-up Settings">
                                                    <NumberField
                                                        label="Upcoming Follow-up Days"
                                                        value={settings.follow_up?.upcoming_days}
                                                        allowEmpty
                                                        min={1}
                                                        placeholder="e.g. 7"
                                                        onChange={(value) => setNestedValue(setSettings, ["follow_up", "upcoming_days"], value)}
                                                    />
                                                    <p className="text-xs text-muted-foreground">Days to show starting tomorrow. Leave blank to show all upcoming follow-ups.</p>
                                                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
                                                        <Toggle
                                                            embedded
                                                            label="Enable Follow-up Reminders by Default"
                                                            value={settings.notifications?.follow_up_reminders_enabled}
                                                            onChange={(value) => setNestedValue(setSettings, ["notifications", "follow_up_reminders_enabled"], value)}
                                                        />

                                                        {settings.notifications?.follow_up_reminders_enabled ? (
                                                            <div className="space-y-4 border-t border-slate-100 bg-slate-50/50 p-4">
                                                                <div className="flex items-start gap-3 rounded-lg border border-amber-100 bg-amber-50/70 px-3 py-2.5 text-amber-800">
                                                                    <BellRing className="mt-0.5 size-4 shrink-0" />
                                                                    <p className="text-xs leading-5">
                                                                        New follow-ups start with this reminder. Staff can change it for an individual follow-up.
                                                                    </p>
                                                                </div>

                                                                <PresetOrCustomDurationField
                                                                    label="Default Reminder Time"
                                                                    value={settings.notifications?.follow_up_reminder_offset_minutes}
                                                                    defaultValue={60}
                                                                    options={[
                                                                        { value: 30, label: "30 minutes before" },
                                                                        { value: 60, label: "1 hour before" },
                                                                        { value: 120, label: "2 hours before" },
                                                                        { value: 1440, label: "1 day before" },
                                                                    ]}
                                                                    min={1}
                                                                    max={10080}
                                                                    suffix="minutes before follow-up"
                                                                    help="Enter 1 minute to 7 days (10,080 minutes)."
                                                                    onChange={(value) => setNestedValue(setSettings, ["notifications", "follow_up_reminder_offset_minutes"], value)}
                                                                />

                                                                {reminderChannels.length > 0 ? (
                                                                    <AdditionalChannelOptions
                                                                        options={reminderChannels}
                                                                        value={settings.notifications?.follow_up_reminder_channels || []}
                                                                        onChange={(value) => setNestedValue(setSettings, ["notifications", "follow_up_reminder_channels"], value)}
                                                                    />
                                                                ) : null}
                                                            </div>
                                                        ) : null}
                                                    </div>
                                                </SettingsCard>
                                            </div>

                                            <div className="space-y-4 xl:col-span-7">
                                                <SettingsCard title="Customer Enquiry Automation" description="Turn customer enquiries into sales-ready leads automatically.">
                                                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
                                                        <Toggle
                                                            embedded
                                                            label="Automatically Create Leads from Customer Enquiries"
                                                            value={settings.automation?.contact_form_leads_enabled}
                                                            onChange={(value) => setNestedValue(setSettings, ["automation", "contact_form_leads_enabled"], value)}
                                                        />

                                                        {settings.automation?.contact_form_leads_enabled ? (
                                                            <div className="space-y-4 border-t border-slate-100 bg-slate-50/50 p-4">
                                                                <div className="flex items-start gap-3 rounded-lg border border-blue-100 bg-blue-50/70 px-3 py-2.5 text-blue-700">
                                                                    <GitBranch className="mt-0.5 size-4 shrink-0" />
                                                                    <div>
                                                                        <p className="text-xs font-semibold">Form-level control remains available</p>
                                                                        <p className="mt-0.5 text-xs leading-5 text-blue-600">
                                                                            Each form can follow this CRM default, always create a lead, or remain enquiry-only.
                                                                        </p>
                                                                    </div>
                                                                </div>

                                                                <PresetOrCustomDurationField
                                                                    label="First Follow-up"
                                                                    value={settings.automation?.contact_form_follow_up_hours}
                                                                    defaultValue={24}
                                                                    options={[
                                                                        { value: 0, label: "Do not schedule automatically" },
                                                                        { value: 4, label: "In 4 hours" },
                                                                        { value: 8, label: "In 8 hours" },
                                                                        { value: 24, label: "Next day" },
                                                                        { value: 48, label: "In 2 days" },
                                                                        { value: 72, label: "In 3 days" },
                                                                    ]}
                                                                    min={0}
                                                                    max={720}
                                                                    suffix="hours after enquiry"
                                                                    help="Choose when the first follow-up should be scheduled. Use 0 to leave it unscheduled."
                                                                    onChange={(value) => setNestedValue(setSettings, ["automation", "contact_form_follow_up_hours"], value)}
                                                                />
                                                            </div>
                                                        ) : null}
                                                    </div>

                                                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
                                                        <Toggle
                                                            embedded
                                                            label="Assign New Leads Automatically"
                                                            value={settings.automation?.auto_assignment_enabled}
                                                            onChange={updateAutoAssignment}
                                                        />
                                                        {settings.automation?.auto_assignment_enabled ? (
                                                            <AutoAssignmentSettings
                                                                staff={assignmentStaff}
                                                                teams={assignmentTeams}
                                                                value={settings.automation?.eligible_staff_ids || []}
                                                                onChange={(value) => setNestedValue(setSettings, ["automation", "eligible_staff_ids"], value)}
                                                            />
                                                        ) : null}
                                                    </div>
                                                </SettingsCard>

                                                <CRMSalesAutomationSettings
                                                    value={settings.sales_automation}
                                                    stages={activePipelineStages}
                                                    onChange={(key, value) => setNestedValue(setSettings, ["sales_automation", key], value)}
                                                />
                                            </div>
                                        </div>
                                        </fieldset>

                                        {canEditSettings ? <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
                                            <span className="text-sm text-slate-500" role="status">{saving ? "Saving changes…" : hasChanges ? "You have unsaved changes." : "No unsaved changes."}</span>
                                            <div className="flex gap-2">
                                            <Button type="button" variant="outline" disabled={saving || !hasChanges} title="Discard unsaved general settings" onClick={() => { setSettings(savedSettings); setSaveErrors([]); }}>Discard Changes</Button>
                                            <Button type="submit" disabled={saving || !hasChanges} title="Save CRM settings">
                                                {saving ? <LoaderCircle className="animate-spin" /> : <Save />}
                                                Save Changes
                                            </Button>
                                            </div>
                                        </div> : null}
                                    </form>
                                </TabsContent>

                                <TabsContent value="pipeline" className="space-y-4">
                                    <p className="text-sm text-slate-500">Changes save automatically. Reordering does not change the default lead status set in General.</p>
                                    {savingStage === "reorder" ? <p role="status" className="flex items-center gap-2 text-sm text-slate-500"><LoaderCircle className="size-4 animate-spin" />Saving pipeline order…</p> : null}
                                    <fieldset disabled={Boolean(savingStage)} className="min-w-0">
                                    <CRMPipelineStageManager
                                        rows={activePipelineStages}
                                        outcomeRows={fixedOutcomeStages}
                                        form={stageForm}
                                        saving={savingStage === "create"}
                                        editingStage={editingStage}
                                        savingStage={savingStage}
                                        setForm={setStageForm}
                                        setEditingStage={setEditingStage}
                                        onAdd={addStage}
                                        onStartEdit={startEditStage}
                                        onCancelEdit={cancelEditStage}
                                        onSave={saveStage}
                                        onDelete={deleteStage}
                                        onReorder={reorderStages}
                                        onToggleSummary={toggleStageSummary}
                                        canManage={canEditSettings}
                                        busy={Boolean(savingStage)}
                                    />
                                    </fieldset>
                                </TabsContent>

                                <TabsContent value="options" className="space-y-6">
                                    <p className="text-sm text-slate-500">Changes save automatically and appear in CRM forms and filters.</p>
                                    {optionsPanel}
                                </TabsContent>
                            </TabsPage>
                        </div>
                        <ConfirmAlertModal
                            alertModalContent={confirmModal.alertModalContent}
                            handleAlertConfirm={confirmModal.handleAlertConfirm}
                            handleAlertClose={confirmModal.handleAlertClose}
                        />
                    </>
                );
            }}
        </CRMSettingOptionsManager>
    );
}

function SettingsLoadError({ message, onRetry }) {
    return (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700">
            <p>{message}</p>
            <Button type="button" variant="outline" className="mt-3" title="Retry loading CRM settings" onClick={onRetry}>Try Again</Button>
        </div>
    );
}

function CRMSettingsSkeleton() {
    return (
        <div className="space-y-6 bg-slate-50/70 p-4 md:p-6">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="flex min-w-0 items-center gap-3">
                        <Skeleton className="size-10 rounded-lg" />
                        <div className="space-y-2">
                            <Skeleton className="h-7 w-44" />
                            <Skeleton className="h-4 w-72 max-w-[70vw]" />
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Skeleton className="h-7 w-20 rounded-full" />
                        <Skeleton className="h-7 w-36 rounded-full" />
                    </div>
                </div>

                <div className="mt-5 grid gap-3 md:grid-cols-3">
                    {Array.from({ length: 3 }).map((_, index) => (
                        <div key={index} className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                            <Skeleton className="h-3 w-24" />
                            <Skeleton className="mt-3 h-5 w-32" />
                        </div>
                    ))}
                </div>
            </div>

            <div className="flex w-full gap-2 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm">
                <Skeleton className="h-10 w-28 rounded-lg" />
                <Skeleton className="h-10 w-36 rounded-lg" />
                <Skeleton className="h-10 w-28 rounded-lg" />
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
                {Array.from({ length: 2 }).map((_, cardIndex) => (
                    <div key={cardIndex} className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
                        <div className="border-b border-slate-100 pb-4">
                            <Skeleton className="h-4 w-24" />
                            <Skeleton className="mt-2 h-4 w-64 max-w-full" />
                        </div>
                        <div className="mt-5 grid gap-4 md:grid-cols-2">
                            {Array.from({ length: cardIndex === 0 ? 4 : 1 }).map((_, fieldIndex) => (
                                <div key={fieldIndex} className="space-y-2">
                                    <Skeleton className="h-4 w-32" />
                                    <Skeleton className="h-10 w-full rounded-md" />
                                </div>
                            ))}
                        </div>
                    </div>
                ))}
            </div>

            <div className="flex justify-end rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
                <Skeleton className="h-10 w-32 rounded-md" />
            </div>
        </div>
    );
}

function AutoAssignmentSettings({ staff = [], teams = [], value = [], onChange }) {
    const [teamFilter, setTeamFilter] = useState("all");
    const selectedIds = value.map(Number);
    const selectedLookup = new Set(selectedIds);
    const selectedTeam = teams.find((team) => String(team.id) === String(teamFilter));
    const visibleMemberIds = new Set((selectedTeam?.member_ids || []).map(Number));
    const visibleStaff = teamFilter === "all"
        ? staff
        : staff.filter((member) => visibleMemberIds.has(Number(member.id)));
    const allVisibleSelected = visibleStaff.length > 0
        && visibleStaff.every((member) => selectedLookup.has(Number(member.id)));

    const toggleStaff = (staffId) => {
        const id = Number(staffId);
        onChange(selectedLookup.has(id)
            ? selectedIds.filter((selectedId) => selectedId !== id)
            : [...selectedIds, id]);
    };

    const toggleVisibleStaff = () => {
        const visibleIds = visibleStaff.map((member) => Number(member.id));

        onChange(allVisibleSelected
            ? selectedIds.filter((selectedId) => !visibleIds.includes(selectedId))
            : [...new Set([...selectedIds, ...visibleIds])]);
    };

    return (
        <div className="border-t border-slate-200 bg-slate-50/70">
            <div className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <h3 className="text-sm font-semibold text-slate-950">Automatic assignment workflow</h3>
                        <p className="mt-1 text-xs leading-5 text-slate-500">New unassigned leads are distributed fairly across your selected team.</p>
                    </div>
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                        Balanced workload
                    </span>
                </div>

                <div className="mt-4 grid gap-2 md:grid-cols-3">
                    <AssignmentRule
                        icon={UserCheck}
                        title="Manual choice wins"
                        description="A staff member selected on the lead is never replaced."
                    />
                    <AssignmentRule
                        icon={ShieldCheck}
                        title="Eligible team only"
                        description="Active staff with CRM access; Super Admin is excluded."
                    />
                    <AssignmentRule
                        icon={Scale}
                        title="Fair distribution"
                        description="Fewest open leads first; longest waiting staff wins a tie."
                    />
                </div>
            </div>

            <div className="border-t border-slate-200 bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                        <div className="text-sm font-semibold text-slate-950">Eligible Staff</div>
                        <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                            {selectedIds.length}/{staff.length} selected
                        </span>
                    </div>
                    {staff.length > 0 ? (
                        <button
                            type="button"
                            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-primary/30 hover:text-primary"
                            onClick={toggleVisibleStaff}
                        >
                            {allVisibleSelected
                                ? (teamFilter === "all" ? "Clear selection" : "Clear team")
                                : (teamFilter === "all" ? "Select all" : "Select team")}
                        </button>
                    ) : null}
                </div>

                {teams.length > 1 ? (
                    <label className="mt-3 grid gap-1.5 text-xs font-medium text-slate-600">
                        <span>Filter by team</span>
                        <select
                            value={teamFilter}
                            onChange={(event) => setTeamFilter(event.target.value)}
                            className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition focus:border-primary"
                        >
                            <option value="all">All teams</option>
                            {teams.map((team) => (
                                <option key={team.id} value={team.id}>{team.name}</option>
                            ))}
                        </select>
                    </label>
                ) : null}

                {staff.length > 0 ? (
                    <div className="mt-3 grid max-h-56 gap-2 overflow-y-auto sm:grid-cols-2">
                        {visibleStaff.map((member) => {
                            const checked = selectedLookup.has(Number(member.id));

                            return (
                                <label
                                    key={member.id}
                                    className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 transition ${
                                        checked
                                            ? "border-blue-300 bg-blue-50/60 shadow-xs"
                                            : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                                    }`}
                                >
                                    <span className={`flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                                        checked ? "bg-primary text-white" : "bg-slate-100 text-slate-600"
                                    }`}>
                                        {staffInitials(member.name)}
                                    </span>
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-sm font-medium text-slate-900">{member.name}</span>
                                        <span className="block truncate text-xs text-slate-500">{member.email || "No email"}</span>
                                    </span>
                                    <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() => toggleStaff(member.id)}
                                        className="size-4 shrink-0 rounded border-slate-300 text-primary"
                                    />
                                </label>
                            );
                        })}
                        {visibleStaff.length === 0 ? (
                            <p className="rounded-lg border border-dashed border-slate-200 px-3 py-4 text-center text-xs text-slate-500 sm:col-span-2">
                                This team has no eligible CRM staff.
                            </p>
                        ) : null}
                    </div>
                ) : (
                    <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-800">
                        No eligible staff found. Give an active staff member CRM Leads access, then return here.
                    </p>
                )}

                <div className="mt-3 flex items-start gap-2 text-xs leading-5 text-slate-500">
                    <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-slate-400" />
                    <span>Only active staff with CRM Leads permission appear in this list.</span>
                </div>

                {staff.length > 0 && selectedIds.length === 0 ? (
                    <p className="mt-2 text-xs font-medium text-rose-600">Select at least one staff member before saving.</p>
                ) : null}
            </div>
        </div>
    );
}

function AssignmentRule({ icon: Icon, title, description }) {
    return (
        <div className="rounded-lg border border-slate-200 bg-white p-3">
            <div className="flex items-center gap-2">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-blue-50 text-primary">
                    <Icon className="size-3.5" />
                </span>
                <span className="text-xs font-semibold text-slate-900">{title}</span>
            </div>
            <p className="mt-2 text-xs leading-5 text-slate-500">{description}</p>
        </div>
    );
}

function staffInitials(name) {
    const parts = String(name || "Staff").trim().split(/\s+/).filter(Boolean);

    return parts.slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "ST";
}
function PresetOrCustomDurationField({
    label,
    value,
    defaultValue,
    options,
    min,
    max,
    suffix,
    help,
    onChange,
}) {
    const numericValue = Number.isFinite(Number(value)) ? Number(value) : defaultValue;
    const matchesPreset = options.some((option) => Number(option.value) === numericValue);
    const [custom, setCustom] = useState(!matchesPreset);

    useEffect(() => {
        if (!matchesPreset) {
            setCustom(true);
        }
    }, [matchesPreset]);

    const handlePresetChange = (event) => {
        if (event.target.value === "custom") {
            setCustom(true);
            return;
        }

        setCustom(false);
        onChange(Number(event.target.value));
    };


    return (
        <label className="grid gap-1.5 text-sm font-medium">
            <span className="text-slate-700">{label}</span>
            <select
                value={custom ? "custom" : String(numericValue)}
                onChange={handlePresetChange}
                className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm outline-none transition focus:border-primary"
            >
                {options.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                ))}
                <option value="custom">Custom</option>
            </select>

            {custom ? (
                <div className="flex w-fit max-w-full overflow-hidden rounded-md border border-slate-200 bg-white shadow-xs transition focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/10">
                    <input
                        type="number"
                        min={min}
                        max={max}
                        step="1"
                        required
                        value={numericValue}
                        onChange={(event) => onChange(Number(event.target.value))}
                        className="h-10 w-24 min-w-0 px-3 text-sm font-medium outline-none sm:w-28"
                    />
                    <span className="flex min-w-0 items-center whitespace-nowrap border-l border-slate-200 bg-slate-50 px-3 text-xs font-normal text-slate-500">{suffix}</span>
                </div>
            ) : null}

            {custom ? <span className="text-xs font-normal text-slate-500">{help}</span> : null}
        </label>
    );
}

function AdditionalChannelOptions({ options = [], value = [], onChange }) {
    const selected = new Set(value);

    const toggleChannel = (channel) => {
        onChange(selected.has(channel)
            ? value.filter((item) => item !== channel)
            : [...value, channel]);
    };

    return (
        <div className="space-y-2 border-t border-slate-200 pt-4">
            <div>
                <div className="text-sm font-medium text-slate-700">Additional Channels</div>
                <p className="mt-0.5 text-xs leading-5 text-slate-500">Choose which configured channels new follow-ups should use by default.</p>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
                {options.map((option) => {
                    const checked = selected.has(option.value);

                    return (
                        <label
                            key={option.value}
                            className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2.5 transition ${
                                checked
                                    ? "border-blue-300 bg-blue-50/70"
                                    : "border-slate-200 bg-white hover:border-slate-300"
                            }`}
                        >
                            <span className="text-sm font-medium text-slate-800">{option.label}</span>
                            <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleChannel(option.value)}
                                className="size-4 rounded border-slate-300 text-primary"
                            />
                        </label>
                    );
                })}
            </div>
        </div>
    );
}

function SummaryTile({ label, value }) {
    return (
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
            <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
            <div className="mt-2 truncate text-sm font-semibold text-slate-950">{value || "Not set"}</div>
        </div>
    );
}

function displayOptionName(options = [], key) {
    return options.find((option) => option.key === key)?.name || key || "Not set";
}


function isFixedOutcomeStage(stage = {}) {
    return Boolean(stage.is_won || stage.is_lost || ["converted", "won", "lost"].includes(stage.key));
}
