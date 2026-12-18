import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";

import { clearBackendTranslationCache } from "@backend/contexts/BackendTranslationContext";

import AutoTranslateModal from "./components/AutoTranslateModal";
import AutoTranslateStatus from "./components/AutoTranslateStatus";
import TranslationHeaderActions from "./components/TranslationHeaderActions";
import TranslationTable from "./components/TranslationTable";
import {
    TranslationExportModal,
    TranslationImportModal,
} from "./components/TranslationTransferModals";
import api from "../../api/axios";
import DataTableFilters from "../../components/table/DataTableFilters";
import DataTablePagination from "../../components/table/DataTablePagination";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "../../modal/ConfirmAlertModal";
import { toastNotify } from "../../utils/toast";

const groupOptions = [
    { value: "backend", label: "Admin Panel" },
    { value: "frontend", label: "Public Website" },
    { value: "shared", label: "Admin Panel & Website" },
];

const allGroupOptions = [{ value: "all", label: "All Areas" }, ...groupOptions];

export default function Translations() {
    const confirmModal = useConfirmAlertModalHook();
    const location = useLocation();
    const navigate = useNavigate();
    const { locale = null } = useParams();
    const [translations, setTranslations] = useState([]);
    const [selectedLanguage, setSelectedLanguage] = useState(null);
    const [languages, setLanguages] = useState([]);
    const [activeLanguages, setActiveLanguages] = useState([]);
    const [search, setSearch] = useState("");
    const [debouncedSearch, setDebouncedSearch] = useState("");
    const [type, setType] = useState("");
    const [group, setGroup] = useState("all");
    const [loading, setLoading] = useState(false);
    const [downloadLoading, setDownloadLoading] = useState(false);
    const [autoTranslateEnabled, setAutoTranslateEnabled] = useState(false);
    const [autoTranslateProviderConfigured, setAutoTranslateProviderConfigured] = useState(false);
    const [autoTranslateQueue, setAutoTranslateQueue] = useState(null);
    const [autoTranslateOpen, setAutoTranslateOpen] = useState(false);
    const [autoTranslateLoading, setAutoTranslateLoading] = useState(false);
    const [autoTranslateStopping, setAutoTranslateStopping] = useState(false);
    const [autoTranslateJob, setAutoTranslateJob] = useState(null);
    const [autoTranslateKeyLoading, setAutoTranslateKeyLoading] = useState("");
    const [savingCell, setSavingCell] = useState("");
    const [editing, setEditing] = useState({});
    const [draftValues, setDraftValues] = useState({});
    const [importLoading, setImportLoading] = useState(false);
    const [importOpen, setImportOpen] = useState(false);
    const [exportOpen, setExportOpen] = useState(false);
    const [currentPage, setCurrentPage] = useState(1);
    const [perPage, setPerPage] = useState(25);
    const [totalPages, setTotalPages] = useState(1);
    const [totalCount, setTotalCount] = useState(0);
    const inputRef = useRef(null);
    const hasLoadedTranslations = useRef(false);
    const isBulkAutoTranslating =
        autoTranslateLoading ||
        ["queued", "running", "cancel_requested"].includes(autoTranslateJob?.status);
    const autoTranslateTotal = Number(autoTranslateJob?.total || 0);
    const autoTranslateProcessed = Math.min(
        Number(autoTranslateJob?.processed || 0),
        autoTranslateTotal
    );
    const autoTranslateProgress =
        autoTranslateTotal > 0
            ? Math.min(100, Math.round((autoTranslateProcessed / autoTranslateTotal) * 100))
            : 0;
    const filterValues = {
        search,
        group,
        type,
    };
    const filterFields = [
        {
            name: "search",
            type: "search",
            placeholder: "Search by key & value...",
            showInToolbar: true,
        },
        {
            name: "group",
            type: "select",
            label: "Used In",
            placeholder: "All Areas",
            options: allGroupOptions,
        },
        {
            name: "type",
            type: "select",
            label: "Text Filter",
            placeholder: "All text",
            options: [
                { value: "not_translated", label: "Not translated" },
                { value: "translated", label: "Translated" },
            ],
        },
    ];
    const paginationMeta = {
        current_page: currentPage,
        last_page: totalPages,
        total: totalCount,
        per_page: perPage,
        from: translations.length > 0 ? (currentPage - 1) * perPage + 1 : null,
        to: translations.length > 0 ? Math.min(currentPage * perPage, totalCount) : null,
    };
    const loadTranslations = useEffectEvent(fetchTranslations);

    const refreshAutoTranslateReadiness = useCallback(async () => {
        setAutoTranslateQueue(null);
        try {
            const response = await api.get("/translation/provider-settings");
            setAutoTranslateEnabled(!!response.data?.autoTranslateEnabled);
            setAutoTranslateProviderConfigured(!!response.data?.activeProviderConfigured);
            setAutoTranslateQueue(response.data?.autoTranslateQueue || null);
        } catch (error) {
            setAutoTranslateQueue({
                state: "unavailable",
                message:
                    error.response?.data?.message ||
                    "Auto Translate readiness could not be checked. Please try again.",
            });
        }
    }, []);

    const openAutoTranslateModal = useCallback(() => {
        setAutoTranslateOpen(true);
        refreshAutoTranslateReadiness();
    }, [refreshAutoTranslateReadiness]);

    useEffect(() => {
        if (editing.cellKey && inputRef.current) {
            inputRef.current.focus();
        }
    }, [editing.cellKey]);

    useEffect(() => {
        setCurrentPage(1);
    }, [debouncedSearch, type, group]);

    useEffect(() => {
        const timeout = setTimeout(() => {
            setDebouncedSearch(search.trim());
        }, 350);

        return () => clearTimeout(timeout);
    }, [search]);

    useEffect(() => {
        hasLoadedTranslations.current = false;
    }, [locale]);

    useEffect(() => {
        loadTranslations(locale, currentPage, perPage, debouncedSearch, type, group);
    }, [locale, debouncedSearch, type, group, currentPage, perPage]);

    useEffect(() => {
        let alive = true;

        api.get("/translation/provider-settings")
            .then((response) => {
                if (!alive) return;

                setAutoTranslateEnabled(!!response.data?.autoTranslateEnabled);
                setAutoTranslateProviderConfigured(!!response.data?.activeProviderConfigured);
                setAutoTranslateQueue(response.data?.autoTranslateQueue || null);
            })
            .catch(() => {
                if (alive) setAutoTranslateEnabled(false);
            });

        return () => {
            alive = false;
        };
    }, []);

    useEffect(() => {
        if (!location.state?.openAutoTranslate || activeLanguages.length === 0) return;

        openAutoTranslateModal();
        navigate(location.pathname, { replace: true, state: null });
    }, [
        activeLanguages.length,
        location.pathname,
        location.state?.openAutoTranslate,
        navigate,
        openAutoTranslateModal,
    ]);

    useEffect(() => {
        if (
            !autoTranslateJob?.id ||
            !["queued", "running", "cancel_requested"].includes(autoTranslateJob.status)
        ) {
            return;
        }

        let cancelled = false;

        const pollStatus = async () => {
            try {
                const response = await api.get(
                    `/translations/auto-translate/status/${autoTranslateJob.id}`
                );
                const nextStatus = response.data;

                if (cancelled) return;

                setAutoTranslateJob(nextStatus);

                if (["completed", "cancelled"].includes(nextStatus.status)) {
                    clearBackendTranslationCache(nextStatus.target || locale);

                    if (nextStatus.status === "completed") {
                        toastNotify.success(nextStatus.message || "Auto translation completed");
                    } else {
                        toastNotify.warning(nextStatus.message || "Auto translation stopped");
                    }

                    await loadTranslations(
                        locale,
                        currentPage,
                        perPage,
                        debouncedSearch,
                        type,
                        group
                    );
                }

                if (nextStatus.status === "failed") {
                    toastNotify.error(nextStatus.message || "Auto translation failed");
                }
            } catch (error) {
                if (!cancelled) {
                    setAutoTranslateJob((prev) =>
                        prev
                            ? {
                                  ...prev,
                                  status: "failed",
                                  message:
                                      error.response?.data?.message ||
                                      "Auto translation status check failed.",
                              }
                            : null
                    );
                }
            }
        };

        const firstPoll = setTimeout(pollStatus, 1500);
        const interval = setInterval(pollStatus, 5000);

        return () => {
            cancelled = true;
            clearTimeout(firstPoll);
            clearInterval(interval);
        };
    }, [
        autoTranslateJob?.id,
        autoTranslateJob?.status,
        locale,
        currentPage,
        perPage,
        debouncedSearch,
        type,
        group,
    ]);

    async function fetchTranslations(
        langParam,
        page = 1,
        limit = 25,
        searchQuery = "",
        typeFilter = "",
        groupFilter = "all"
    ) {
        setLoading(!hasLoadedTranslations.current);
        const langToFetch = langParam || locale;
        const endpoint = langToFetch ? `/translations/${langToFetch}` : "/translations";

        try {
            const res = await api.get(endpoint, {
                params: {
                    key: searchQuery,
                    type: typeFilter,
                    group: groupFilter,
                    page,
                    per_page: limit,
                },
            });

            setTranslations(res.data.translations || []);
            setLanguages(res.data.languages || []);
            setActiveLanguages(res.data.activeLanguages || res.data.languages || []);
            setSelectedLanguage(res.data.selectedLanguage || null);

            if (res.data.pagination) {
                setCurrentPage(res.data.pagination.current_page);
                setPerPage(res.data.pagination.per_page);
                setTotalPages(res.data.pagination.last_page);
                setTotalCount(res.data.pagination.total);
            }
        } finally {
            hasLoadedTranslations.current = true;
            setLoading(false);
        }
    }

    const updateValue = async (id, value, langCode, key, translationGroup = "shared") => {
        let newId = id;

        if (id) {
            await api.put(`/translation/${id}`, { value });
        } else {
            const res = await api.post("/translation", {
                locale: langCode,
                group: translationGroup,
                key,
                value,
            });
            newId = res.data.id;
        }

        clearBackendTranslationCache(langCode);
        setEditing({});
        setDraftValues((prev) => {
            const next = { ...prev };
            delete next[`${translationGroup}:${key}:${langCode}`];
            return next;
        });
        setTranslations((prev) =>
            prev.map((translation) => {
                if (
                    translation.key !== key ||
                    translation.group !== translationGroup ||
                    !translation.values
                ) {
                    return translation;
                }

                return {
                    ...translation,
                    values: {
                        ...translation.values,
                        [langCode]: { ...(translation.values[langCode] || {}), id: newId, value },
                    },
                };
            })
        );
    };

    async function autoTranslateMissingValues({ locale: targetLocale, group: targetGroup }) {
        if (!autoTranslateEnabled) {
            toastNotify.error("Auto translation is disabled in Translation Settings.");
            return;
        }

        setAutoTranslateLoading(true);
        setAutoTranslateJob(null);

        try {
            const response = await api.post(
                `/translations/${targetLocale}/auto-translate`,
                targetGroup === "all" ? {} : { group: targetGroup }
            );
            const nextStatus = response.data?.status || null;
            setAutoTranslateJob(nextStatus);
            setAutoTranslateOpen(false);
            toastNotify.success(
                response.data?.job_id
                    ? response.data?.message || "Auto translation started"
                    : nextStatus?.message ||
                          response.data?.message ||
                          "All values are already translated."
            );
        } catch (error) {
            const failedStatus = error.response?.data?.status;

            if (failedStatus) {
                setAutoTranslateJob(failedStatus);
                toastNotify.error(
                    failedStatus.message ||
                        error.response?.data?.message ||
                        "Auto translation failed"
                );
            } else {
                notifyAutoTranslateError(error);
            }
        } finally {
            setAutoTranslateLoading(false);
        }
    }

    async function stopAutoTranslation() {
        if (!autoTranslateJob?.id || autoTranslateStopping) return;

        const confirmed = await confirmModal.configAlertModal({
            title: "Stop auto translation?",
            message:
                "Translations already completed will remain saved. The remaining translations will not be processed.",
            type: "warning",
            confirmText: "Stop Translation",
            cancelText: "Continue Translating",
        });

        if (!confirmed) return;

        confirmModal.handleAlertClose();
        setAutoTranslateStopping(true);

        try {
            const response = await api.post(
                `/translations/auto-translate/status/${autoTranslateJob.id}/cancel`
            );
            setAutoTranslateJob(response.data);

            if (response.data?.status === "cancelled") {
                clearBackendTranslationCache(response.data?.target || locale);
                toastNotify.warning(response.data?.message || "Auto translation stopped");
                await fetchTranslations(
                    locale,
                    currentPage,
                    perPage,
                    debouncedSearch,
                    type,
                    group
                );
            }
        } catch (error) {
            toastNotify.error(
                error.response?.data?.message || "Auto translation could not be stopped."
            );
        } finally {
            setAutoTranslateStopping(false);
        }
    }

    async function autoTranslateSingleKey(key, langCode, translationGroup = "shared") {
        if (!autoTranslateEnabled) {
            toastNotify.error("Auto translation is disabled in Translation Settings.");
            return;
        }

        const loadingKey = `${translationGroup}:${key}:${langCode}`;
        setAutoTranslateKeyLoading(loadingKey);

        try {
            const response = await api.post(`/translations/${langCode}/auto-translate-key`, {
                key,
                group: translationGroup,
                preview: true,
            });
            const translation = response.data?.translation;

            if (translation) {
                setDraftValues((prev) => ({
                    ...prev,
                    [loadingKey]: translation.value || "",
                }));
                setEditing((prev) => ({
                    id: translation.id || prev.id,
                    cellKey: loadingKey,
                    value:
                        prev.cellKey === loadingKey ? prev.value : translation.original_value || "",
                }));
            } else {
                setEditing({});
            }
        } catch (error) {
            notifyAutoTranslateError(error);
        } finally {
            setAutoTranslateKeyLoading("");
        }
    }

    const startEditing = (cell, cellKey) => {
        setDraftValues((prev) => ({
            ...prev,
            [cellKey]: cell?.value || "",
        }));
        setEditing({ id: cell?.id, cellKey, value: cell?.value || "" });
    };

    const cancelEditing = (cellKey) => {
        setDraftValues((prev) => {
            const next = { ...prev };
            delete next[cellKey];
            return next;
        });
        setEditing({});
    };

    const updateDraftValue = (cellKey, value) => {
        setDraftValues((prev) => ({
            ...prev,
            [cellKey]: value,
        }));
    };

    const saveEditing = async (cell, cellKey, langCode, key, translationGroup) => {
        const nextValue = draftValues[cellKey] ?? "";
        const originalValue =
            editing.cellKey === cellKey ? (editing.value ?? "") : (cell?.value ?? "");

        if (nextValue === originalValue) {
            cancelEditing(cellKey);
            return;
        }

        setSavingCell(cellKey);

        try {
            await updateValue(cell?.id, nextValue, langCode, key, translationGroup);
            toastNotify.success("Translation saved successfully");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Translation save failed");
        } finally {
            setSavingCell("");
        }
    };

    const notifyAutoTranslateError = (error) => {
        const message =
            error.response?.data?.message ||
            (error.response?.status === 422
                ? "Translation provider is not configured. Please configure a provider in Translation Settings."
                : "Auto translation failed");

        toastNotify.error(message);
    };

    const updateFilters = (updater) => {
        const nextFilters = typeof updater === "function" ? updater(filterValues) : updater;

        setSearch(nextFilters.search ?? "");
        setGroup(nextFilters.group ?? "all");
        setType(nextFilters.type ?? "");
    };

    const resetFilters = () => {
        setSearch("");
        setGroup("all");
        setType("");
        setCurrentPage(1);
    };

    const changePerPage = (nextPerPage) => {
        setPerPage(Number(nextPerPage));
        setCurrentPage(1);
    };

    async function deleteTranslation(key, translationGroup = "shared") {
        const confirmed = await confirmModal.configAlertModal({
            title: "Delete Translation",
            message: "Are you sure you want to delete this translation key and all its values?",
            type: "danger",
            confirmText: "Delete",
            cancelText: "Cancel",
        });

        if (!confirmed) return;

        await api.delete(`/translation/${key}`, { params: { group: translationGroup } });
        clearBackendTranslationCache();
        confirmModal.handleAlertClose();

        const newPage =
            translations.length === 1 && currentPage > 1 ? currentPage - 1 : currentPage;
        setCurrentPage(newPage);
        fetchTranslations(locale, newPage, perPage, debouncedSearch, type, group);
    }

    function openImportTranslationsModal() {
        setExportOpen(false);
        setImportOpen(true);
    }

    async function importTranslations({ file, strategy }) {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("duplicate_strategy", strategy || "fill_empty");
        setImportLoading(true);

        try {
            const response = await api.post("/translations/import", formData, {
                headers: { "Content-Type": "multipart/form-data" },
            });
            const summary = response.data?.summary || {};
            clearBackendTranslationCache(locale || null);
            setCurrentPage(1);
            await fetchTranslations(locale, 1, perPage, debouncedSearch, type, group);
            setImportOpen(false);
            toastNotify.success(
                `${summary.created || 0} added, ${summary.updated || 0} updated, ${summary.skipped || 0} unchanged.`
            );
        } catch (err) {
            const message = err.response?.data?.errors?.file?.[0] || err.response?.data?.message;
            toastNotify.error(message || "Import failed. Please check your file and try again.");
        } finally {
            setImportLoading(false);
        }
    }

    function openExportTranslationsModal() {
        setImportOpen(false);
        setExportOpen(true);
    }

    async function exportTranslations(options) {
        const downloaded = await downloadTranslations(
            options.format,
            options.type,
            options.languages
        );
        if (downloaded) setExportOpen(false);
    }

    const downloadTranslations = async (format = "xlsx", exportType = "", languageCodes = []) => {
        try {
            setDownloadLoading(true);
            const response = await api.get("/translations/export", {
                params: {
                    format,
                    type: exportType,
                    languages: languageCodes,
                },
                responseType: "blob",
            });
            const blob = new Blob([response.data], {
                type: response.headers["content-type"] || "application/octet-stream",
            });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            const contentDisposition = response.headers["content-disposition"] || "";
            const fileNameMatch = contentDisposition.match(/filename="?([^"]+)"?/);
            link.href = url;
            link.download = fileNameMatch?.[1] || `translations.${format}`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
            toastNotify.success("Translations exported successfully");
            return true;
        } catch (err) {
            console.error("Download error:", err);
            let message = err.response?.data?.message;

            if (err.response?.data instanceof Blob) {
                try {
                    message = JSON.parse(await err.response.data.text())?.message;
                } catch {
                    // Keep the admin-friendly fallback when the server response is not JSON.
                }
            }

            toastNotify.error(message || "Failed to export translations. Please try again.");
            return false;
        } finally {
            setDownloadLoading(false);
        }
    };

    return (
        <>
            <TranslationHeaderActions
                selectedLanguage={selectedLanguage}
                loading={loading}
                importLoading={importLoading}
                downloadLoading={downloadLoading}
                showAutoTranslate={
                    activeLanguages.some(
                        (language) =>
                            String(language.code).toLowerCase() !== "en" &&
                            language.status !== false
                    ) && String(locale || "").toLowerCase() !== "en"
                }
                isBulkAutoTranslating={isBulkAutoTranslating}
                onImport={openImportTranslationsModal}
                onExport={openExportTranslationsModal}
                onAutoTranslate={openAutoTranslateModal}
            />

            <AutoTranslateModal
                open={autoTranslateOpen}
                busy={autoTranslateLoading}
                languages={activeLanguages}
                fixedLanguageCode={locale}
                initialGroup={group}
                enabled={autoTranslateEnabled}
                providerConfigured={autoTranslateProviderConfigured}
                queueStatus={autoTranslateQueue}
                onClose={() => setAutoTranslateOpen(false)}
                onSubmit={autoTranslateMissingValues}
            />

            <TranslationImportModal
                open={importOpen}
                busy={importLoading}
                onClose={() => setImportOpen(false)}
                onImport={importTranslations}
                onOpenExport={openExportTranslationsModal}
            />
            <TranslationExportModal
                open={exportOpen}
                busy={downloadLoading}
                languages={activeLanguages.length > 0 ? activeLanguages : languages}
                onClose={() => setExportOpen(false)}
                onExport={exportTranslations}
            />

            <AutoTranslateStatus
                job={autoTranslateJob}
                total={autoTranslateTotal}
                processed={autoTranslateProcessed}
                progress={autoTranslateProgress}
                stopping={autoTranslateStopping}
                onStop={stopAutoTranslation}
                onDismiss={() => setAutoTranslateJob(null)}
            />

            <DataTableFilters
                title="Translation List"
                variant="dropdown"
                fields={filterFields}
                filters={filterValues}
                setFilters={updateFilters}
                manual={false}
                debounceMs={350}
                onReset={resetFilters}
                className="[&+div]:!mt-0"
            />

            <div className="rounded-b-xl border common-border-color bg-white shadow-sales-report">
                <TranslationTable
                    loading={loading}
                    translations={translations}
                    languages={languages}
                    currentPage={currentPage}
                    perPage={perPage}
                    editing={editing}
                    draftValues={draftValues}
                    savingCell={savingCell}
                    showAutoTranslate={
                        autoTranslateEnabled && autoTranslateProviderConfigured
                    }
                    autoTranslateKeyLoading={autoTranslateKeyLoading}
                    inputRef={inputRef}
                    onDraftChange={updateDraftValue}
                    onStartEditing={startEditing}
                    onCancelEditing={cancelEditing}
                    onSaveEditing={saveEditing}
                    onAutoTranslateKey={autoTranslateSingleKey}
                    onDelete={deleteTranslation}
                />

                <DataTablePagination
                    meta={paginationMeta}
                    page={currentPage}
                    setPage={setCurrentPage}
                    loading={loading}
                    perPage={perPage}
                    onPerPageChange={changePerPage}
                    perPageOptions={[25, 50, 100, 200, 500, 1000]}
                    className="mt-6 rounded bg-gray-50"
                />

                <ConfirmAlertModal
                    alertModalContent={confirmModal.alertModalContent}
                    handleAlertConfirm={confirmModal.handleAlertConfirm}
                    handleAlertClose={confirmModal.handleAlertClose}
                />
            </div>
        </>
    );
}
