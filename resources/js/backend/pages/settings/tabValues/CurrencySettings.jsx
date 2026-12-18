import { CircleDollarSign, Edit3, Plus, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import CommonButton from "@/backend/components/button/Button";
import SecondaryButton from "@/backend/components/button/SecondaryButton";
import CurrencySelect from "@/backend/components/input/CurrencySelect";
import InputSelect from "@/backend/components/input/InputSelect";

import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import { useSettingsContext } from "@backend/contexts/SettingsContext";
import useCan from "@backend/hooks/useCan";
import { AppModal } from "@backend/modal/AppModal";
import { currencyService } from "@backend/services/currencyService";
import { formatCurrency } from "@backend/utils/currencyFormat";
import { conversionRate } from "@backend/utils/documentCurrency";
import { toastNotify } from "@backend/utils/toast";

import CurrencyRateApiSettings from "./CurrencyRateApiSettings";

const EMPTY_FORM = {
    code: "",
    name: "",
    symbol: "",
    symbol_position: "before",
    decimal_places: 2,
    decimal_separator: ".",
    thousand_separator: ",",
    exchange_rate: "",
    status: "active",
};

const statusOptions = [
    { value: "", label: "All statuses" },
    { value: "active", label: "Active" },
    { value: "inactive", label: "Inactive" },
];

const positionOptions = [
    { value: "before", label: "Before amount" },
    { value: "after", label: "After amount" },
];

const inputClass =
    "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-cPrimary600 disabled:bg-slate-50 disabled:text-slate-400";

export default function CurrencySettings() {
    const can = useCan();
    const canManage = can("settings-edit");
    const [currencies, setCurrencies] = useState([]);
    const [meta, setMeta] = useState({});
    const [filters, setFilters] = useState({ search: "", status: "", page: 1 });
    const [form, setForm] = useState(EMPTY_FORM);
    const [editing, setEditing] = useState(null);
    const [formOpen, setFormOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [defaultCurrency, setDefaultCurrency] = useState(null);
    const [defaultModalOpen, setDefaultModalOpen] = useState(false);
    const [selectedDefaultCurrency, setSelectedDefaultCurrency] = useState(null);
    const [defaultSaving, setDefaultSaving] = useState(false);
    const [apiModalOpen, setApiModalOpen] = useState(false);
    const [rateApiSettings, setRateApiSettings] = useState(null);
    const [rateApiLoadError, setRateApiLoadError] = useState("");
    const [errors, setErrors] = useState({});
    const { refresh } = useSettingsContext();
    const businessCode = defaultCurrency?.code || "USD";
    const businessRateFor = (currency) => conversionRate(currency.code, businessCode, [currency, defaultCurrency].filter(Boolean));

    const loadCurrencies = useCallback(async () => {
        setLoading(true);
        try {
            const [listResponse, settingsResponse] = await Promise.all([
                currencyService.list({
                    search: filters.search,
                    status: filters.status,
                    page: filters.page,
                    perPage: 15,
                }),
                currencyService.publicSettings(),
            ]);
            setCurrencies(listResponse.data?.data?.items || []);
            setMeta(listResponse.data?.data?.meta || {});
            const currencySettings = settingsResponse.data?.data || {};
            setDefaultCurrency(currencySettings.default_currency || null);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to load currencies.");
        } finally {
            setLoading(false);
        }
    }, [filters]);

    useEffect(() => {
        loadCurrencies();
    }, [loadCurrencies]);

    useEffect(() => {
        let active = true;
        currencyService.rateApiSettings().then(({ data }) => {
            if (active) setRateApiSettings(data.data);
        }).catch((error) => {
            if (active) setRateApiLoadError(error.response?.data?.message || "Could not load exchange rate API settings.");
        });
        return () => { active = false; };
    }, []);

    const resetForm = () => {
        setForm(EMPTY_FORM);
        setEditing(null);
        setErrors({});
    };

    const openCreateForm = () => {
        resetForm();
        setFormOpen(true);
    };

    const openEditForm = (currency) => {
        setEditing(currency);
        setForm({
            code: currency.code || "",
            name: currency.name || "",
            symbol: currency.symbol || "",
            symbol_position: currency.symbol_position || "before",
            decimal_places: currency.decimal_places ?? 2,
            decimal_separator: currency.decimal_separator || ".",
            thousand_separator: currency.thousand_separator || ",",
            exchange_rate: businessRateFor(currency),
            status: currency.status || "active",
        });
        setErrors({});
        setFormOpen(true);
    };

    const setValue = (key, value) => {
        setForm((current) => ({ ...current, [key]: value,
            ...(key === "code" && !editing ? { exchange_rate: value.trim().toUpperCase() === businessCode ? 1 : "" } : {}),
        }));
        setErrors((current) => ({ ...current, [key]: undefined }));
    };

    const handleSave = async () => {
        setSaving(true);
        setErrors({});
        try {
            const payload = {
                ...form,
                code: String(form.code || "")
                    .toUpperCase()
                    .trim(),
                name: String(form.name || "").trim(),
                symbol: String(form.symbol || "").trim(),
                decimal_places: Number(form.decimal_places),
                exchange_rate: undefined,
                ...(!editing || Number(form.exchange_rate) !== Number(businessRateFor(editing)) ? {
                    business_exchange_rate: form.code.trim().toUpperCase() === businessCode ? 1 : form.exchange_rate,
                    rate_currency: businessCode,
                } : {}),
            };
            const response = editing
                ? await currencyService.update(editing.id, payload)
                : await currencyService.create(payload);

            toastNotify.success(response.data?.message || "Currency saved successfully.");
            setFormOpen(false);
            resetForm();
            await loadCurrencies();
        } catch (error) {
            if (error.response?.status === 422) {
                setErrors(error.response?.data?.errors || {});
            }
            toastNotify.error(error.response?.data?.message || "Failed to save currency.");
        } finally {
            setSaving(false);
        }
    };

    const openDefaultCurrencyModal = () => {
        setSelectedDefaultCurrency(
            defaultCurrency
                ? {
                      id: defaultCurrency.id,
                      value: defaultCurrency.code,
                      label: `${defaultCurrency.code} - ${defaultCurrency.name}`,
                  }
                : null
        );
        setDefaultModalOpen(true);
    };

    const handleDefaultCurrencySave = async () => {
        if (
            !canManage ||
            !selectedDefaultCurrency?.id ||
            selectedDefaultCurrency.value === defaultCurrency?.code
        ) {
            return;
        }

        setDefaultSaving(true);
        try {
            const response = await currencyService.setBase(selectedDefaultCurrency.id);
            setDefaultCurrency(response.data?.data || null);
            setDefaultModalOpen(false);
            await Promise.all([loadCurrencies(), refresh?.()]);
            toastNotify.success(response.data?.message || "Default currency updated successfully.");
        } catch (error) {
            toastNotify.error(
                error.response?.data?.errors?.currency?.[0] ||
                    error.response?.data?.message ||
                    "Failed to update default currency."
            );
        } finally {
            setDefaultSaving(false);
        }
    };
    const handleDelete = async (currency) => {
        if (!canManage || currency.is_base) {
            return;
        }

        if (
            !window.confirm(
                `Delete ${currency.code}? Existing records should keep their stored currency code.`
            )
        ) {
            return;
        }

        try {
            const response = await currencyService.remove(currency.id);
            toastNotify.success(response.data?.message || "Currency deleted.");
            await loadCurrencies();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to delete currency.");
        }
    };

    const setTableFilters = (updater) => {
        setFilters((current) => {
            const next = typeof updater === "function" ? updater(current) : updater;
            const changed = next.search !== current.search || next.status !== current.status;

            return { ...next, page: changed ? 1 : next.page };
        });
    };

    return (
        <div className="space-y-4">
                <CurrencyRateApiSettings
                    settings={rateApiSettings}
                    loadError={rateApiLoadError}
                    onSettingsChange={setRateApiSettings}
                    canManage={canManage}
                    onSynced={loadCurrencies}
                    open={apiModalOpen}
                    onClose={() => setApiModalOpen(false)}
                    onConfigure={() => setApiModalOpen(true)}
                    currencyActions={<>
                        <Button type="button" variant="outline" className="h-10 rounded-lg px-3.5 has-[>svg]:px-3.5" onClick={openDefaultCurrencyModal}><CircleDollarSign size={16} />Set Default Currency</Button>
                        <Button type="button" className="h-10 rounded-lg px-3.5 has-[>svg]:px-3.5" onClick={openCreateForm}><Plus size={16} />Add Currency</Button>
                    </>}
                />

            <div>
                <DataTableFilters
                    variant="dropdown"
                    title={<div className="flex flex-wrap items-center gap-3">
                        <span className="text-base font-semibold text-slate-900">Currency List</span>
                        <span className="rounded-md bg-slate-100 px-2 py-1 text-[11px] font-normal text-slate-600">Default: <span className="font-semibold">{businessCode}</span></span>
                    </div>}
                    fields={[
                        {
                            name: "search",
                            type: "search",
                            placeholder: "Search code, name, or symbol",
                            showInToolbar: true,
                        },
                        {
                            name: "status",
                            type: "select",
                            label: "Status",
                            placeholder: "All statuses",
                            options: statusOptions.filter((option) => option.value),
                        },
                    ]}
                    filters={filters}
                    setFilters={setTableFilters}
                    manual={false}
                />
                <div className="data-table-shell overflow-hidden rounded-b-xl border border-slate-200 bg-white">
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-slate-200 text-sm">
                            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                                <tr>
                                    <th className="px-4 py-3">Currency</th>
                                    <th className="px-4 py-3">Format</th>
                                    <th className="px-4 py-3">Exchange Rate ({businessCode})</th>
                                    <th className="px-4 py-3">Status</th>
                                    <th className="px-4 py-3 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 bg-white">
                                {loading ? (
                                    <tr>
                                        <td
                                            className="px-4 py-8 text-center text-slate-500"
                                            colSpan={5}
                                        >
                                            Loading currencies...
                                        </td>
                                    </tr>
                                ) : currencies.length === 0 ? (
                                    <tr>
                                        <td
                                            className="px-4 py-8 text-center text-slate-500"
                                            colSpan={5}
                                        >
                                            No currencies found.
                                        </td>
                                    </tr>
                                ) : (
                                    currencies.map((currency) => (
                                        <tr key={currency.id}>
                                            <td className="px-4 py-3">
                                                <div className="flex items-center gap-3">
                                                    <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-sm font-bold text-slate-700">
                                                        {currency.symbol}
                                                    </span>
                                                    <div>
                                                        <div className="flex items-center gap-2 font-semibold text-slate-950">
                                                            {currency.code}
                                                            {currency.is_base && (
                                                                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                                                                    Default
                                                                </span>
                                                            )}
                                                        </div>
                                                        <p className="text-xs text-slate-500">
                                                            {currency.name}
                                                        </p>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-4 py-3 text-slate-600">
                                                {sampleFormat(currency)}
                                                <p className="text-xs text-slate-400">
                                                    {currency.decimal_places} decimals
                                                </p>
                                            </td>
                                            <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                                                {Number(businessRateFor(currency)) > 0 ? `1 ${currency.code} = ${Number(businessRateFor(currency)).toLocaleString('en-US', { maximumFractionDigits: 8 })} ${businessCode}` : 'Rate not set'}
                                            </td>
                                            <td className="px-4 py-3">
                                                <span
                                                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${currency.status === "active" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}
                                                >
                                                    {currency.status}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="flex justify-end gap-1">
                                                    {canManage && (
                                                        <IconButton
                                                            title={`Edit ${currency.code}`}
                                                            onClick={() => openEditForm(currency)}
                                                        >
                                                            <Edit3 size={15} />
                                                        </IconButton>
                                                    )}
                                                    {canManage && !currency.is_base && (
                                                        <IconButton
                                                            title={`Delete ${currency.code}`}
                                                            danger
                                                            onClick={() => handleDelete(currency)}
                                                        >
                                                            <Trash2 size={15} />
                                                        </IconButton>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                    <DataTablePagination
                        type="paginate"
                        meta={meta}
                        page={filters.page}
                        setPage={(page) => setFilters((current) => ({ ...current, page }))}
                        loading={loading}
                        perPage={meta.per_page || 15}
                    />
                </div>
            </div>

            <DefaultCurrencyModal
                open={defaultModalOpen}
                currentCurrency={defaultCurrency}
                selectedCurrency={selectedDefaultCurrency}
                saving={defaultSaving}
                canManage={canManage}
                onChange={(code, option) =>
                    setSelectedDefaultCurrency(option ? { ...option, value: code } : null)
                }
                onSave={handleDefaultCurrencySave}
                onClose={() => {
                    if (!defaultSaving) {
                        setDefaultModalOpen(false);
                    }
                }}
            />
            <CurrencyFormModal
                open={formOpen}
                editing={editing}
                form={form}
                businessCurrency={businessCode}
                errors={errors}
                saving={saving}
                canManage={canManage}
                onChange={setValue}
                onSave={handleSave}
                onClose={() => {
                    setFormOpen(false);
                    resetForm();
                }}
            />
        </div>
    );
}

function DefaultCurrencyModal({
    open,
    currentCurrency,
    selectedCurrency,
    saving,
    canManage,
    onChange,
    onSave,
    onClose,
}) {
    const unchanged = selectedCurrency?.value === currentCurrency?.code;

    return (
        <AppModal
            openModal={open}
            onClose={(nextOpen) => {
                if (nextOpen === false || nextOpen === undefined) {
                    onClose();
                }
            }}
            title="Set Default Currency"
            subTitle="Choose the shared default used across orders, reports, and money displays."
            maxWidth="sm:max-w-[560px]"
            footer={
                <div className="flex w-full flex-wrap justify-end gap-2">
                    <SecondaryButton
                        label="Cancel"
                        leftSvgIcon={<X size={16} />}
                        onClick={onClose}
                        isDisabled={saving}
                    />
                    <CommonButton
                        label="Set Default"
                        loadingText="Updating..."
                        onClick={onSave}
                        isLoading={saving}
                        isDisabled={!canManage || !selectedCurrency?.id || unchanged}
                    />
                </div>
            }
        >
            <div className="space-y-3">
                <CurrencySelect
                    label="Default Currency"
                    value={selectedCurrency?.value || ""}
                    onChange={onChange}
                    isCloseable={false}
                    disabled={saving}
                />
                <p className="text-xs leading-5 text-slate-500">
                    Options are loaded from active currencies. This also updates Default Currency in
                    General Settings.
                    Conversion rates are calculated from USD reference rates. Existing documents keep their saved currency and rate.
                </p>
            </div>
        </AppModal>
    );
}
function CurrencyFormModal({
    open,
    editing,
    form,
    businessCurrency,
    errors,
    saving,
    canManage,
    onChange,
    onSave,
    onClose,
}) {
    const isDefaultCurrency = form.code.trim().toUpperCase() === businessCurrency;
    return (
        <AppModal
            openModal={open}
            onClose={(nextOpen) => {
                if (nextOpen === false || nextOpen === undefined) {
                    onClose();
                }
            }}
            title={editing ? `Edit ${editing.code}` : "Add Currency"}
            subTitle={`Configure currency formatting and its exchange rate in ${businessCurrency}.`}
            maxWidth="sm:max-w-[860px]"
            footer={
                <div className="flex w-full flex-wrap justify-end gap-2">
                    <SecondaryButton
                        label="Cancel"
                        leftSvgIcon={<X size={16} />}
                        onClick={onClose}
                        isDisabled={saving}
                    />
                    <CommonButton
                        label={editing ? "Update Currency" : "Create Currency"}
                        onClick={onSave}
                        isLoading={saving}
                        loadingText="Saving..."
                        isDisabled={!canManage}
                    />
                </div>
            }
        >
            <div className="space-y-5">
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    <Field label="Code" error={errors.code}>
                        <input
                            value={form.code}
                            onChange={(event) => onChange("code", event.target.value.toUpperCase())}
                            maxLength={3}
                            className={`${inputClass} uppercase`}
                            placeholder="USD"
                            disabled={Boolean(editing)}
                        />
                    </Field>
                    <Field label="Name" error={errors.name}>
                        <input
                            value={form.name}
                            onChange={(event) => onChange("name", event.target.value)}
                            className={inputClass}
                            placeholder="US Dollar"
                        />
                    </Field>
                    <Field label="Symbol" error={errors.symbol}>
                        <input
                            value={form.symbol}
                            onChange={(event) => onChange("symbol", event.target.value)}
                            className={inputClass}
                            placeholder="$"
                        />
                    </Field>
                    <InputSelect
                        label="Symbol Position"
                        value={form.symbol_position}
                        onChange={(value) => onChange("symbol_position", value)}
                        options={positionOptions}
                    />
                    <Field label="Decimal Places" error={errors.decimal_places}>
                        <input
                            value={form.decimal_places}
                            onChange={(event) => onChange("decimal_places", event.target.value)}
                            type="number"
                            min="0"
                            max="8"
                            className={inputClass}
                        />
                    </Field>
                    <Field label="Decimal Separator" error={errors.decimal_separator}>
                        <input
                            value={form.decimal_separator}
                            onChange={(event) => onChange("decimal_separator", event.target.value)}
                            className={inputClass}
                            maxLength={4}
                        />
                    </Field>
                    <Field label="Thousand Separator" error={errors.thousand_separator}>
                        <input
                            value={form.thousand_separator}
                            onChange={(event) => onChange("thousand_separator", event.target.value)}
                            className={inputClass}
                            maxLength={4}
                        />
                    </Field>
                    <Field label="Exchange Rate" error={errors.business_exchange_rate || errors.exchange_rate || errors.rate_currency}>
                        <input type="number" name="business_exchange_rate" min="0.00000001" max="999999999999" step="0.00000001" value={isDefaultCurrency ? 1 : form.exchange_rate} disabled={isDefaultCurrency || saving} required={!isDefaultCurrency} onChange={(event) => onChange('exchange_rate', event.target.value)} className={inputClass} placeholder={`Amount in ${businessCurrency}`} />
                        <span className="mt-1.5 block text-[11px] leading-5 text-slate-500">{isDefaultCurrency ? 'The default currency exchange rate is always 1.' : `1 ${form.code.trim().toUpperCase() || 'selected currency'} = ${form.exchange_rate || 'rate'} ${businessCurrency}`}</span>
                        {!isDefaultCurrency && form.code.trim().toUpperCase() === "USD" ? <span className="mt-1 block text-[11px] leading-5 text-slate-500">Changing this rate also updates other currency conversions to {businessCurrency}.</span> : null}
                    </Field>
                    <InputSelect
                        label="Status"
                        value={form.status}
                        onChange={(value) => onChange("status", value)}
                        options={statusOptions.filter((option) => option.value)}
                        disabled={Boolean(editing?.is_base)}
                    />

                </div>
            </div>
        </AppModal>
    );
}

function Field({ label, error, children }) {
    return (
        <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-600">{label}</span>
            {children}
            {error && (
                <span className="mt-1 block text-xs text-red-600">
                    {Array.isArray(error) ? error[0] : error}
                </span>
            )}
        </label>
    );
}

function IconButton({ title, onClick, danger = false, children }) {
    return (
        <button
            type="button"
            title={title}
            onClick={onClick}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition ${danger ? "border-red-100 text-red-600 hover:bg-red-50" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}
        >
            {children}
        </button>
    );
}

function sampleFormat(currency) {
    return formatCurrency(1234.56, currency);
}
