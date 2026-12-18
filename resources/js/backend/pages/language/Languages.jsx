import { IconLanguage } from "@tabler/icons-react";
import { Plus } from "lucide-react";
import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import { StatusSwitch, ToggleButton } from "@backend/components/input/toggle";
import SkeletonTable from "@backend/components/skeletons/SkeletonTable";
import {
    clearBackendTranslationCache,
    useTranslate,
} from "@backend/contexts/BackendTranslationContext";

import api from "../../api/axios";
import { Button } from "../../components/ui/button";
import { TableDeleteButton, TableEditButton, TableActionButton } from "../../components/ui/buttons";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "../../components/ui/table";
import useCan from "../../hooks/useCan";
import { ROUTES } from "../../lib/routes";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "../../modal/ConfirmAlertModal";
import { openFormModal } from "../../modal/ModalFormProvider";
import { getLanguageFlagUrl, presetLangs } from "../../utils/presetLangs";
import { toastNotify } from "../../utils/toast";

export default function Languages() {
    const can = useCan();
    const canCreateLanguage = can("languages-create");
    const canEditLanguage = can("languages-edit");
    const canDeleteLanguage = can("languages-delete");
    const canChangeLanguageStatus = can("languages-status");
    const canManageTranslations = can("translation");
    const navigate = useNavigate();
    const t = useTranslate();
    const confirmModal = useConfirmAlertModalHook();
    const [languages, setLanguages] = useState([]);
    const [loading, setLoading] = useState(true);
    const [actionLoading, setActionLoading] = useState(false);
    const [autoTranslateEnabled, setAutoTranslateEnabled] = useState(false);
    const [autoTranslateProviderConfigured, setAutoTranslateProviderConfigured] = useState(false);
    const [autoTranslateQueue, setAutoTranslateQueue] = useState(null);

    const yesNoOptions = [
        { value: "false", label: t("No") },
        { value: "true", label: t("Yes") },
    ];
    const directionOptions = [
        { value: "false", label: t("LTR") },
        { value: "true", label: t("RTL") },
    ];
    const normalizeLanguageName = (value) =>
        String(value || "")
            .trim()
            .toLowerCase();
    const availableLangs = useMemo(
        () =>
            presetLangs.filter(
                (preset) =>
                    !languages.some(
                        (language) =>
                            language.code === preset.code ||
                            normalizeLanguageName(language.label) ===
                                normalizeLanguageName(preset.label)
                    )
            ),
        [languages]
    );
    const loadLanguages = useEffectEvent(fetchLanguages);
    const loadTranslationSettings = useEffectEvent(fetchTranslationSettings);

    useEffect(() => {
        loadLanguages();
        loadTranslationSettings();
    }, []);

    async function fetchLanguages() {
        setLoading(true);
        try {
            const response = await api.get("/languages");
            setLanguages(response.data || []);
        } catch (error) {
            console.error(error);
            toastNotify.error(t("Failed to load languages"));
        } finally {
            setLoading(false);
        }
    }

    async function fetchTranslationSettings() {
        try {
            const response = await api.get("/translation/provider-settings");
            setAutoTranslateEnabled(!!response.data?.autoTranslateEnabled);
            setAutoTranslateProviderConfigured(!!response.data?.activeProviderConfigured);
            setAutoTranslateQueue(response.data?.autoTranslateQueue || null);
        } catch {
            setAutoTranslateEnabled(false);
            setAutoTranslateProviderConfigured(false);
            setAutoTranslateQueue(null);
        }
    }

    function openCreateLanguageModal() {
        openFormModal({
            mode: "create",
            title: t("Add Language"),
            buttonName: t("Add Language"),
            formColumns: 2,
            initialData: {
                code: "",
                rtl: "false",
                is_default: "false",
                auto_translate: [],
            },
            fields: [
                {
                    name: "code",
                    label: t("Language"),
                    type: "searchable-select",
                    required: true,
                    colSpan: "full",
                    placeholder: t("Select Language"),
                    searchPlaceholder: t("Search language by name or code"),
                    emptyMessage: t("No languages found"),
                    options: availableLangs.map((lang) => ({
                        value: lang.code,
                        label: lang.label,
                        description: lang.code,
                        image: getLanguageFlagUrl(lang.code),
                        searchText: `${lang.label} ${lang.code}`,
                    })),
                },
                {
                    name: "rtl",
                    label: t("Text Direction"),
                    type: "radio",
                    required: true,
                    options: directionOptions,
                },
                {
                    name: "is_default",
                    label: t("Set As Default"),
                    type: "radio",
                    required: true,
                    options: yesNoOptions,
                },
                ...(autoTranslateEnabled
                    ? [
                          {
                              name: "auto_translate",
                              label: t("Auto Translate"),
                              type: "checkbox",
                              required: false,
                              colSpan: "full",
                              disabled:
                                  !autoTranslateProviderConfigured ||
                                  autoTranslateQueue?.state === "unavailable",
                              helpText: !autoTranslateProviderConfigured
                                  ? t(
                                        "Set up and test a translation provider before using Auto Translate."
                                    )
                                  : autoTranslateQueue?.message,
                              options: [
                                  {
                                      value: "yes",
                                      label: t("Translate all existing keys for this language"),
                                  },
                              ],
                          },
                      ]
                    : []),
            ],
            onSubmit: async ({ inputValues }) => {
                const selectedLang = presetLangs.find((lang) => lang.code === inputValues.code);

                if (!selectedLang) {
                    toastNotify.error(t("Please select a language"));
                    throw new Error("Language not selected");
                }

                if (
                    languages.some(
                        (language) =>
                            language.code === selectedLang.code ||
                            normalizeLanguageName(language.label) ===
                                normalizeLanguageName(selectedLang.label)
                    )
                ) {
                    toastNotify.error(t("This language is already added."));
                    throw new Error("Duplicate language");
                }

                const payload = {
                    code: selectedLang.code,
                    label: selectedLang.label,
                    rtl: inputValues.rtl === "true",
                    is_default: inputValues.is_default === "true",
                    status: true,
                    auto_translate:
                        autoTranslateEnabled &&
                        Array.isArray(inputValues.auto_translate) &&
                        inputValues.auto_translate.includes("yes"),
                };

                const response = await api.post("/languages", payload);
                await fetchLanguages();
                toastNotify.success(
                    payload.auto_translate
                        ? autoTranslateQueue?.worker_online
                            ? t("Language added. Auto translation started.")
                            : t(
                                  "Language added. Auto translation was queued and will start when the worker runs."
                              )
                        : t("Language added successfully")
                );
                return response;
            },
        });
    }

    function openEditLanguageModal(language) {
        openFormModal({
            mode: "edit",
            title: t("Edit Language"),
            buttonName: t("Save Changes"),
            formColumns: 2,
            initialData: {
                code: language.code,
                rtl: String(!!language.rtl),
                is_default: String(!!language.is_default),
            },
            fields: [
                {
                    name: "code",
                    label: t("Language"),
                    type: "searchable-select",
                    required: true,
                    disabled: true,
                    clearable: false,
                    colSpan: "full",
                    helpText: t("Language cannot be changed after it is added."),
                    options: [
                        {
                            value: language.code,
                            label: language.label,
                            description: language.code,
                            image: getLanguageFlagUrl(language.code),
                        },
                    ],
                },
                {
                    name: "rtl",
                    label: t("Text Direction"),
                    type: "radio",
                    required: true,
                    options: directionOptions,
                },
                {
                    name: "is_default",
                    label: t("Set As Default"),
                    type: "radio",
                    required: true,
                    options: language.is_default
                        ? yesNoOptions.filter((option) => option.value === "true")
                        : yesNoOptions,
                    helpText: language.is_default
                        ? t("Set another language as default before changing this one.")
                        : undefined,
                },
            ],
            onSubmit: async ({ inputValues }) => {
                const payload = {
                    ...language,
                    code: language.code,
                    label: language.label,
                    rtl: inputValues.rtl === "true",
                    is_default: inputValues.is_default === "true",
                };

                const response = await api.put(`/languages/${language.id}`, payload);
                await fetchLanguages();
                toastNotify.success(t("Language updated successfully"));
                return response;
            },
        });
    }

    async function deleteLanguage(language) {
        if (language.is_default) {
            toastNotify.warning(
                t("Set another language as default before deleting this one.")
            );
            return;
        }

        const confirmed = await confirmModal.configAlertModal({
            title: t("Delete Language"),
            message: `${t("Are you sure you want to delete language")} "${language.label}"?`,
            type: "danger",
            confirmText: t("Delete"),
            cancelText: t("Cancel"),
        });

        if (!confirmed) return;

        setActionLoading(true);
        try {
            await api.delete(`/languages/${language.id}`);
            clearBackendTranslationCache(language.code);
            setLanguages((current) => current.filter((item) => item.id !== language.id));
            toastNotify.success(t("Language deleted successfully"));
        } catch (error) {
            console.error(error);
            toastNotify.error(t("Delete failed"));
        } finally {
            setActionLoading(false);
            confirmModal.handleAlertClose();
        }
    }

    // Only one default at a time
    async function handleDefaultToggle(id) {
        const previousLanguages = languages;
        setActionLoading(true);
        setLanguages((current) =>
            current.map((language) =>
                language.id === id
                    ? { ...language, is_default: true, status: true }
                    : { ...language, is_default: false }
            )
        );

        try {
            await api.put(`/languages/${id}/default`, { is_default: true });
            toastNotify.success(t("Default language updated successfully"));
        } catch (error) {
            console.error(error);
            setLanguages(previousLanguages);
            toastNotify.error(t("Default language update failed"));
        } finally {
            setActionLoading(false);
        }
    }

    function handleRowClick(lang) {
        navigate(`${ROUTES.language.translations(lang.code)}`);
    }

    return (
        <>
            <div>
                <div className="mb-6 flex items-center justify-between">
                    <div>
                        <h2 className="text-2xl font-bold">{t("Languages")}</h2>
                        <p className="mt-1 text-sm text-gray-600">
                            {t(
                                "languages.management_description",
                                "Manage available site languages and translation access."
                            )}
                        </p>
                    </div>
                    <div className="flex items-center gap-2">
                        {canManageTranslations && (
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => navigate(ROUTES.language.translations())}
                            >
                                <IconLanguage size={16} />
                                {t("Manage Translations")}
                            </Button>
                        )}
                        {canCreateLanguage && (
                            <Button
                                type="button"
                                onClick={openCreateLanguageModal}
                                disabled={availableLangs.length === 0}
                            >
                                <Plus size={16} />
                                {t("Add New Language")}
                            </Button>
                        )}
                    </div>
                </div>

                <div className="rounded border bg-white">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>{t("S.N")}</TableHead>
                                <TableHead>{t("Name")}</TableHead>
                                <TableHead>{t("Code")}</TableHead>
                                <TableHead>{t("RTL")}</TableHead>
                                <TableHead>{t("Default")}</TableHead>
                                <TableHead>{t("Status")}</TableHead>
                                <TableHead>{t("Options")}</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody className="bg-white">
                            {loading ? (
                                <SkeletonTable rows={5} cols={7} actions={3} />
                            ) : languages.length > 0 ? (
                                languages.map((lang, idx) => (
                                    <TableRow key={lang.id}>
                                        <TableCell>{idx + 1}</TableCell>
                                        <TableCell
                                            className="cursor-pointer px-4 py-2"
                                            onClick={() => handleRowClick(lang)}
                                        >
                                            {lang.label}
                                        </TableCell>
                                        <TableCell
                                            className="cursor-pointer px-4 py-2"
                                            onClick={() => handleRowClick(lang)}
                                        >
                                            <div className="flex items-center gap-2">
                                                <img
                                                    src={getLanguageFlagUrl(lang.code)}
                                                    alt={lang.code}
                                                    className="h-4 w-6 rounded border"
                                                />
                                                <span className="font-mono">{lang.code}</span>
                                            </div>
                                        </TableCell>

                                        <TableCell>{lang.rtl ? t("Yes") : t("No")}</TableCell>
                                        <TableCell>
                                            <ToggleButton
                                                isActive={!!lang.is_default}
                                                activeColor="blue"
                                                disabled={!canChangeLanguageStatus || actionLoading || !!lang.is_default}
                                                title={
                                                    lang.is_default
                                                        ? t("Current default language")
                                                        : t("Set as default language")
                                                }
                                                onClick={() => handleDefaultToggle(lang.id)}
                                            />
                                        </TableCell>
                                        <TableCell>
                                            <StatusSwitch
                                                status={!!lang.status}
                                                id={lang.id}
                                                table={"languages"}
                                                setData={setLanguages}
                                                disabled={!canChangeLanguageStatus || !!lang.is_default}
                                                title={
                                                    lang.is_default
                                                        ? t(
                                                              "Set another language as default before deactivating this one."
                                                          )
                                                        : undefined
                                                }
                                            />
                                        </TableCell>
                                        <TableCell className="text-right flex gap-2">
                                            {canManageTranslations && (
                                                <TableActionButton
                                                    color="teal"
                                                    icon={IconLanguage}
                                                    title={t("Manage Translations")}
                                                    onClick={() => handleRowClick(lang)}
                                                />
                                            )}
                                            {canEditLanguage && (
                                                <TableEditButton
                                                    title={t("Edit")}
                                                    onClick={() => openEditLanguageModal(lang)}
                                                    disabled={actionLoading}
                                                />
                                            )}
                                            {canDeleteLanguage && (
                                                <TableDeleteButton
                                                    title={
                                                        lang.is_default
                                                            ? t(
                                                                  "Set another language as default before deleting this one."
                                                              )
                                                            : t("Delete")
                                                    }
                                                    onClick={() => deleteLanguage(lang)}
                                                    disabled={actionLoading || !!lang.is_default}
                                                />
                                            )}
                                        </TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell
                                        colSpan={6}
                                        className="py-10 text-center text-gray-500"
                                    >
                                        {t("No languages found. Please add a language.")}
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </div>
            </div>

            <ConfirmAlertModal
                alertModalContent={confirmModal.alertModalContent}
                handleAlertConfirm={confirmModal.handleAlertConfirm}
                handleAlertClose={confirmModal.handleAlertClose}
            />
        </>
    );
}
