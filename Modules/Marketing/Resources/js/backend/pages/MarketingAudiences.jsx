import { useCallback, useEffect, useMemo, useState } from "react";
import { Users } from "lucide-react";
import useCan from "@backend/hooks/useCan";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { toastNotify } from "@backend/utils/toast";
import AudienceActionsMenu from "../components/AudienceActionsMenu";
import AudienceBuilderDialog, {
    AudienceSourceTabs,
    audienceSourceKey,
} from "../components/AudienceBuilderDialog";
import { LoadingBlock, PageHeader } from "../components/MarketingComponents";
import { marketingService } from "../services/marketingService";

export default function MarketingAudiences() {
    const can = useCan();
    const confirmModal = useConfirmAlertModalHook();
    const [rows, setRows] = useState([]);
    const [sources, setSources] = useState([]);
    const [activeSource, setActiveSource] = useState("customers");
    const [loading, setLoading] = useState(true);
    const [builderOpen, setBuilderOpen] = useState(false);
    const [editingAudience, setEditingAudience] = useState(null);
    const [workingId, setWorkingId] = useState(null);

    const reload = useCallback(async () => {
        setLoading(true);
        try {
            const [audiencesResponse, metaResponse] = await Promise.all([
                marketingService.audiences({ per_page: 100 }),
                marketingService.audienceMeta(),
            ]);
            setRows(audiencesResponse.data?.data?.items || []);
            setSources(metaResponse.data?.data?.sources || []);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to load audiences");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        reload();
    }, [reload]);

    useEffect(() => {
        if (!sources.length || sources.some((source) => source.key === activeSource)) return;
        setActiveSource(sources[0].key);
    }, [activeSource, sources]);

    const visibleRows = useMemo(
        () => rows.filter((row) => audienceSourceKey(row) === activeSource),
        [activeSource, rows]
    );
    const source = sources.find((item) => item.key === activeSource);

    const mergeAudience = (audience, previous = null) => {
        const next = {
            ...audience,
            campaigns_count: audience.campaigns_count ?? previous?.campaigns_count ?? 0,
        };
        setRows((current) => [
            next,
            ...current.filter((item) => Number(item.id) !== Number(next.id)),
        ]);

        return next;
    };

    const duplicateAudience = async (audience) => {
        setWorkingId(audience.id);
        try {
            const response = await marketingService.createAudience({
                name: audience.name + " (Copy)",
                description: audience.description,
                filters: audience.filters || {},
                is_active: true,
            });
            mergeAudience(response.data?.data);
            toastNotify.success("Audience duplicated.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to duplicate audience");
        } finally {
            setWorkingId(null);
        }
    };

    const toggleAudience = async (audience) => {
        if (audience.is_active) {
            const confirmed = await confirmModal.configAlertModal({
                title: "Archive Audience",
                message:
                    "Archive this audience? It will be hidden from new campaigns, while campaign history remains available.",
                type: "warning",
                confirmText: "Archive",
                cancelText: "Cancel",
            });
            if (!confirmed) return;
        }

        setWorkingId(audience.id);
        try {
            const response = await marketingService.updateAudience(audience.id, {
                name: audience.name,
                description: audience.description,
                filters: audience.filters || {},
                is_active: !audience.is_active,
            });
            mergeAudience(response.data?.data, audience);
            toastNotify.success(audience.is_active ? "Audience archived." : "Audience activated.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to update audience");
        } finally {
            setWorkingId(null);
            confirmModal.handleAlertClose();
        }
    };

    const deleteAudience = async (audience) => {
        const confirmed = await confirmModal.configAlertModal({
            title: "Delete Audience",
            message: "Permanently delete this unused audience? This cannot be undone.",
            type: "danger",
            confirmText: "Delete",
            cancelText: "Cancel",
        });
        if (!confirmed) return;

        setWorkingId(audience.id);
        try {
            await marketingService.deleteAudience(audience.id);
            setRows((current) => current.filter((item) => item.id !== audience.id));
            toastNotify.success("Audience deleted.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to delete audience");
        } finally {
            setWorkingId(null);
            confirmModal.handleAlertClose();
        }
    };

    return (
        <div className="space-y-5 bg-slate-50/70 p-4 md:p-6">
            <PageHeader
                title="Audiences"
                description="Build audiences from customers, CRM leads or newsletter subscribers, then select them in a campaign."
                icon={Users}
                action={
                    can("marketing-audiences-create")
                        ? () => {
                              setEditingAudience(null);
                              setBuilderOpen(true);
                          }
                        : null
                }
                actionLabel="Create audience"
            />
            {loading ? (
                <LoadingBlock />
            ) : (
                <>
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <AudienceSourceTabs
                                sources={sources}
                                value={activeSource}
                                onChange={setActiveSource}
                            />
                            <span className="text-xs font-medium text-slate-500">
                                {visibleRows.length} saved audiences
                            </span>
                        </div>
                        {source ? (
                            <p className="mt-3 text-sm text-slate-500">{source.description}</p>
                        ) : null}
                    </div>
                    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                        {visibleRows.map((row) => (
                            <div
                                key={row.id}
                                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
                            >
                                <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <h3 className="font-semibold text-slate-900">{row.name}</h3>
                                        <p className="mt-1 text-sm text-slate-500">
                                            {row.description || "Saved marketing audience"}
                                        </p>
                                    </div>
                                    <div className="flex shrink-0 items-center gap-1">
                                        <span className="rounded-full bg-violet-50 px-3 py-1 text-sm font-bold text-violet-700">
                                            {Number(row.estimated_count || 0).toLocaleString()}
                                        </span>
                                        <AudienceActionsMenu
                                            audience={row}
                                            busy={workingId === row.id}
                                            canEdit={can("marketing-audiences-edit")}
                                            canCreate={can("marketing-audiences-create")}
                                            canDelete={can("marketing-audiences-delete")}
                                            onEdit={(audience) => {
                                                setEditingAudience(audience);
                                                setBuilderOpen(true);
                                            }}
                                            onDuplicate={duplicateAudience}
                                            onToggleActive={toggleAudience}
                                            onDelete={deleteAudience}
                                        />
                                    </div>
                                </div>
                                <div className="mt-3 flex items-center gap-2 text-xs">
                                    <span
                                        className={
                                            row.is_active
                                                ? "rounded-full bg-emerald-50 px-2 py-1 font-semibold text-emerald-700"
                                                : "rounded-full bg-slate-100 px-2 py-1 font-semibold text-slate-500"
                                        }
                                    >
                                        {row.is_active ? "Active" : "Archived"}
                                    </span>
                                    {Number(row.campaigns_count || 0) > 0 ? (
                                        <span className="text-slate-500">
                                            Used by {Number(row.campaigns_count)} campaigns
                                        </span>
                                    ) : null}
                                </div>
                                <div className="mt-4 flex flex-wrap gap-1">
                                    {Object.entries(row.filters || {})
                                        .filter(([key]) => key !== "source")
                                        .map(([key, value]) => (
                                            <span
                                                key={key}
                                                className="rounded bg-slate-100 px-2 py-1 text-xs text-slate-600"
                                            >
                                                {key.replaceAll("_", " ")}: {String(value)}
                                            </span>
                                        ))}
                                </div>
                            </div>
                        ))}
                        {!visibleRows.length ? (
                            <div className="col-span-full rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
                                No {source?.label || "customer"} audience yet. Create one using
                                simple filters.
                            </div>
                        ) : null}
                    </div>
                </>
            )}
            <AudienceBuilderDialog
                open={builderOpen}
                onOpenChange={(nextOpen) => {
                    setBuilderOpen(nextOpen);
                    if (!nextOpen) setEditingAudience(null);
                }}
                sources={sources}
                initialSource={activeSource}
                audience={editingAudience}
                onSaved={(audience) => {
                    const saved = mergeAudience(audience, editingAudience);
                    setActiveSource(audienceSourceKey(saved));
                }}
            />
            <ConfirmAlertModal
                alertModalContent={confirmModal.alertModalContent}
                handleAlertConfirm={confirmModal.handleAlertConfirm}
                handleAlertClose={confirmModal.handleAlertClose}
            />
        </div>
    );
}
