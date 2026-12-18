import { ChevronDown, MapPin, Save } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";

import ImagePickerControl from "@backend/components/media/image/ImagePickerControl";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import { AddButton, CancelButton, TableDeleteButton, TableEditButton } from "@backend/components/ui/buttons";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@backend/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@backend/components/ui/table";
import useCan from "@backend/hooks/useCan";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { locationService } from "@backend/services/locationService";
import { toastNotify } from "@backend/utils/toast";

const emptyForm = {
    parent_id: "",
    type: "country",
    name: "",
    slug: "",
    country_code: "",
    postal_code: "",
    timezone: "",
    currency_code: "",
    phone_code: "",
    latitude: "",
    longitude: "",
    image: "",
    banner_image: "",
    is_featured: false,
    supported_modules: [],
    description: "",
    sort_order: 0,
    status: true,
};

const inputClass = "common-input-text min-h-10 w-full rounded-br8 border border-cGray200 bg-white px-3 py-2 text-sm leading-5 outline-none transition-all duration-200 focus:border-cPrimary600 dark:border-cDarkCharcoal dark:bg-cDarkView";
const defaultFilters = { search: "", status: "" };
const locationTypes = [
    { value: "country", label: "Country" },
    { value: "state", label: "State / Province" },
    { value: "city", label: "City" },
    { value: "area", label: "Area" },
];
const parentTypesByLocationType = {
    country: [],
    state: ["country"],
    city: ["state"],
    area: ["city"],
};
const childTypeByParentType = {
    country: "state",
    state: "city",
    city: "area",
    area: "area",
};
const labelClass = "space-y-1 text-sm font-medium text-cMainBlack dark:text-white";
const normalizeModuleSlug = (moduleKey) => String(moduleKey || "").trim().replace(/_/g, "-");
const formatModuleLabel = (moduleKey) => String(moduleKey || "")
    .replace(/[_-]/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
const mediaUrlValue = (value) => {
    if (value === null || value === undefined) return "";
    if (typeof value === "string") return value;
    if (Array.isArray(value)) return mediaUrlValue(value[0]);
    if (typeof value === "object") {
        return String(value.url || value.path || value.src || value.image || "");
    }

    return String(value);
};

export default function LocationManager() {
    const confirmModal = useConfirmAlertModalHook();
    const can = useCan();
    const [searchParams, setSearchParams] = useSearchParams();
    const lockedModule = searchParams.get("module") || "";
    const urlParentId = searchParams.get("parent_id") || "";
    const [locations, setLocations] = useState([]);
    const [options, setOptions] = useState({ locations: [] });
    const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0, per_page: 15 });
    const [page, setPage] = useState(1);
    const [filters, setFilters] = useState({ ...defaultFilters });
    const [activeParent, setActiveParent] = useState(null);
    const [parentTrail, setParentTrail] = useState([]);
    const [form, setForm] = useState(emptyForm);
    const [parentSearch, setParentSearch] = useState("");
    const [parentPickerOpen, setParentPickerOpen] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [formModalOpen, setFormModalOpen] = useState(false);
    const [showMoreFields, setShowMoreFields] = useState(false);
    const [loading, setLoading] = useState(true);
    const [parentLoading, setParentLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const locationRequestRef = useRef(0);
    const parentRequestRef = useRef(0);

    const locationOptions = useMemo(
        () => (options.locations || []).filter((location) => location.id !== editingId),
        [editingId, options.locations],
    );
    const parentOptions = useMemo(() => {
        const searchTerm = parentSearch.trim().toLowerCase();

        if (!searchTerm) {
            return locationOptions;
        }

        const matches = locationOptions.filter((location) => {
            const label = `${location.parent?.name || ""} ${location.name || ""} ${location.slug || ""}`.toLowerCase();

            return label.includes(searchTerm);
        });
        const selected = locationOptions.find((location) => String(location.id) === String(form.parent_id));

        return selected && !matches.some((location) => location.id === selected.id)
            ? [selected, ...matches]
            : matches;
    }, [form.parent_id, locationOptions, parentSearch]);
    const selectedParent = useMemo(
        () => locationOptions.find((location) => String(location.id) === String(form.parent_id)),
        [form.parent_id, locationOptions],
    );
    const formatParentName = (location) => (
        location?.parent?.name ? `${location.parent.name} / ${location.name}` : location?.name
    );
    const formatTrailName = (location) => location?.name || "";
    const canLocationAction = (action) => {
        if (can(`locations-${action}`)) return true;

        const moduleSlug = normalizeModuleSlug(lockedModule);

        return Boolean(moduleSlug) && can(`${moduleSlug}-locations-${action}`);
    };
    const canCreateLocation = () => activeParent?.type !== "area" && canLocationAction("add");

    const fetchLocations = async (nextFilters = filters) => {
        const requestId = ++locationRequestRef.current;
        setLoading(true);
        try {
            const response = await locationService.list({
                page,
                search: nextFilters.search || undefined,
                module: lockedModule || undefined,
                parent_id: urlParentId || undefined,
                root_only: urlParentId ? undefined : true,
                status: nextFilters.status === "" ? undefined : nextFilters.status === "active",
            });
            if (requestId === locationRequestRef.current) {
                setLocations(response.data?.data || []);
                setMeta(response.data?.meta || { current_page: 1, last_page: 1, total: 0, per_page: 15 });
            }
        } catch {
            if (requestId === locationRequestRef.current) {
                toastNotify.error("Failed to load locations");
            }
        } finally {
            if (requestId === locationRequestRef.current) {
                setLoading(false);
            }
        }
    };

    const fetchOptions = async (params = {}) => {
        const requestId = ++parentRequestRef.current;
        setParentLoading(true);
        try {
            const response = await locationService.options({
                limit: 25,
                module: lockedModule || undefined,
                ...params,
            });
            const data = response.data?.data || {};
            if (requestId === parentRequestRef.current) {
                setOptions((current) => ({
                    ...current,
                    locations: data.locations || [],
                }));
            }
        } catch {
            if (requestId === parentRequestRef.current) {
                setOptions((current) => ({ ...current, locations: [] }));
            }
        } finally {
            if (requestId === parentRequestRef.current) {
                setParentLoading(false);
            }
        }
    };

    useEffect(() => () => {
        locationRequestRef.current += 1;
        parentRequestRef.current += 1;
    }, []);

    useEffect(() => {
        if (!formModalOpen) return;

        const validParentTypes = parentTypesByLocationType[form.type] || [];

        setOptions((current) => ({ ...current, locations: [] }));

        if (!validParentTypes.length) {
            parentRequestRef.current += 1;
            setParentLoading(false);
            return;
        }

        const timer = window.setTimeout(() => {
            fetchOptions({
                search: parentSearch || undefined,
                exclude_id: editingId || undefined,
                include_id: form.parent_id || undefined,
                types: validParentTypes,
            });
        }, 300);

        return () => window.clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [editingId, form.parent_id, form.type, formModalOpen, parentSearch]);

    useEffect(() => {
        if (!urlParentId) {
            setActiveParent(null);
            setParentTrail([]);
            return;
        }

        let active = true;

        locationService.show(urlParentId)
            .then((response) => {
                if (!active) return;

                const loc = response.data?.data;
                if (!loc) return;

                const ancestors = [];
                let cursor = loc.parent;
                while (cursor) {
                    ancestors.unshift(cursor);
                    cursor = cursor.parent;
                }

                setActiveParent(loc);
                setParentTrail([...ancestors, loc]);
            })
            .catch(() => {
                if (!active) return;
                setActiveParent(null);
                setParentTrail([]);
                setSearchParams((prev) => { prev.delete("parent_id"); return prev; });
            });

        return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [urlParentId]);

    useEffect(() => {
        fetchLocations();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [lockedModule, urlParentId, page]);

    const set = (field, value) => setForm((current) => ({ ...current, [field]: value }));

    const resetForm = () => {
        setForm(emptyForm);
        setParentSearch("");
        setParentPickerOpen(false);
        setEditingId(null);
        setShowMoreFields(false);
    };

    const closeFormModal = () => {
        setFormModalOpen(false);
        resetForm();
    };

    const openCreateModal = () => {
        if (!canCreateLocation()) return;

        resetForm();
        if (activeParent?.id) {
            setForm((current) => ({
                ...current,
                parent_id: String(activeParent.id),
                type: childTypeByParentType[activeParent.type] || "area",
            }));
        }
        setFormModalOpen(true);
    };

    const changeLocationType = (type) => {
        const allowedParentTypes = parentTypesByLocationType[type] || [];
        const currentParent = selectedParent || (
            String(activeParent?.id) === String(form.parent_id) ? activeParent : null
        );

        setForm((current) => ({
            ...current,
            type,
            parent_id: currentParent && allowedParentTypes.includes(currentParent.type)
                ? current.parent_id
                : "",
        }));
        setParentSearch("");
        setParentPickerOpen(false);
    };

    const payload = () => ({
        ...form,
        parent_id: form.parent_id ? Number(form.parent_id) : null,
        slug: "",
        sort_order: Number(form.sort_order || 0),
        latitude: form.latitude === "" ? null : Number(form.latitude),
        longitude: form.longitude === "" ? null : Number(form.longitude),
        image: mediaUrlValue(form.image),
        banner_image: mediaUrlValue(form.banner_image),
        supported_modules: editingId
            ? (Array.isArray(form.supported_modules) ? form.supported_modules : [])
            : (lockedModule ? [lockedModule] : (Array.isArray(form.supported_modules) ? form.supported_modules : [])),
    });

    const submit = async (event) => {
        event.preventDefault();
        const nextPayload = payload();
        const action = editingId ? "edit" : "add";

        if (!canLocationAction(action)) {
            toastNotify.error("You do not have permission for this action");
            return;
        }

        setSaving(true);

        try {
            if (editingId) {
                await locationService.update(editingId, nextPayload, lockedModule);
                toastNotify.success("Location updated");
            } else {
                await locationService.create(nextPayload, lockedModule);
                toastNotify.success("Location created");
            }
            closeFormModal();
            fetchLocations();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Location save failed");
        } finally {
            setSaving(false);
        }
    };

    const editLocation = (location) => {
        if (!canLocationAction("edit", location)) return;

        setEditingId(location.id);
        setParentSearch("");
        setParentPickerOpen(false);
        setForm({
            parent_id: location.parent_id ? String(location.parent_id) : "",
            type: location.type || "country",
            name: location.name || "",
            slug: location.slug || "",
            country_code: location.country_code || "",
            postal_code: location.postal_code || "",
            timezone: location.timezone || "",
            currency_code: location.currency_code || "",
            phone_code: location.phone_code || "",
            latitude: location.latitude ?? "",
            longitude: location.longitude ?? "",
            image: location.image || "",
            banner_image: location.banner_image || "",
            is_featured: Boolean(location.is_featured),
            supported_modules: Array.isArray(location.supported_modules) ? location.supported_modules : [],
            description: location.description || "",
            sort_order: location.sort_order ?? 0,
            status: location.status !== false,
        });
        setFormModalOpen(true);
    };

    const deleteLocation = async (location) => {
        if (!canLocationAction("delete")) return;

        const confirmed = await confirmModal.configAlertModal({
            title: "Delete Location",
            message: `Delete "${location.name}"? This cannot be undone.`,
            type: "danger",
            confirmText: "Delete",
            cancelText: "Cancel",
        });

        if (!confirmed) return;

        try {
            await locationService.destroy(location.id, lockedModule);
            toastNotify.success("Location deleted");
            fetchLocations();
        } catch (error) {
            const validationMessage = error.response?.data?.errors?.location?.[0];
            toastNotify.error(validationMessage || error.response?.data?.message || "Delete failed");
        } finally {
            confirmModal.handleAlertClose();
        }
    };

    const submitSearch = (nextFilters = filters) => {
        if (page === 1) {
            fetchLocations(nextFilters);
            return;
        }

        setPage(1);
    };

    const resetFilters = () => {
        const nextFilters = { ...defaultFilters };
        setFilters(nextFilters);
        submitSearch(nextFilters);
    };

    const openChildren = (location) => {
        if (!Number(location.children_count || 0)) return;

        setSearchParams((prev) => { prev.set("parent_id", location.id); return prev; });
        setPage(1);
    };

    const clearActiveParent = () => {
        setSearchParams((prev) => { prev.delete("parent_id"); return prev; });
        setPage(1);
    };

    const openParentTrailStep = (index) => {
        const target = parentTrail[index];
        setSearchParams((prev) => {
            if (target) prev.set("parent_id", target.id);
            else prev.delete("parent_id");
            return prev;
        });
        setPage(1);
    };

    const canSaveLocation = canLocationAction(editingId ? "edit" : "add");
    const tableColumnCount = 5;

    return (
        <div className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                    <h1 className="flex items-center gap-2 text-2xl font-semibold text-cMainBlack dark:text-white">
                        <MapPin size={22} />
                        {lockedModule ? `${formatModuleLabel(lockedModule)} Destinations` : "Locations"}
                    </h1>
                    <p className="text-sm text-cTextLightGray">
                        {lockedModule
                            ? `Manage destination hierarchy for the ${formatModuleLabel(lockedModule)} module.`
                            : "Shared destination/location hierarchy for the project."}
                    </p>
                </div>
                {canCreateLocation() ? (
                    <AddButton type="button" onClick={openCreateModal}>
                        Add Location
                    </AddButton>
                ) : null}
            </div>

            {activeParent ? (
                <div className="rounded-br12 border common-border-color bg-white p-3 text-sm shadow-sales-report dark:bg-cDarkCard">
                    <div className="flex flex-wrap items-center gap-1 text-cTextLightGray">
                        <span>Showing children under</span>
                        <button
                            type="button"
                            className="font-medium text-cPrimary600 hover:underline"
                            onClick={clearActiveParent}
                        >
                            All locations
                        </button>
                        {parentTrail.map((location, index) => {
                            const isLast = index === parentTrail.length - 1;

                            return (
                                <span key={`${location.id}-${index}`} className="flex items-center gap-1">
                                    <span>/</span>
                                    {isLast ? (
                                        <span className="font-medium text-cMainBlack dark:text-white">{formatTrailName(location)}</span>
                                    ) : (
                                        <button
                                            type="button"
                                            className="font-medium text-cPrimary600 hover:underline"
                                            onClick={() => openParentTrailStep(index)}
                                        >
                                            {formatTrailName(location)}
                                        </button>
                                    )}
                                </span>
                            );
                        })}
                    </div>
                </div>
            ) : null}

            <DataTableFilters
                variant="dropdown"
                title={`${lockedModule ? `${formatModuleLabel(lockedModule)} Location` : "Location"} List`}
                fields={[
                    { name: "search", type: "search", placeholder: "Search name or slug...", showInToolbar: true },
                    { name: "status", type: "select", label: "Status", placeholder: "All statuses", options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }] },
                ]}
                filters={filters}
                setFilters={setFilters}
                manual={false}
                onSearch={submitSearch}
                onReset={resetFilters}
                debounceMs={400}
            />
            <div className="data-table-shell overflow-hidden rounded-b-xl border common-border-color bg-white shadow-sales-report dark:bg-cDarkCard">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead className="w-16">SL</TableHead>
                            <TableHead>Location</TableHead>
                            <TableHead>State/City</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="text-right">Action</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {loading ? (
                            <TableRow>
                                <TableCell colSpan={tableColumnCount} className="py-10 text-center text-cTextLightGray">Loading locations...</TableCell>
                            </TableRow>
                        ) : locations.length ? locations.map((location, index) => (
                            <TableRow key={location.id}>
                                <TableCell className="text-cTextLightGray">
                                    {((meta.current_page || page || 1) - 1) * (meta.per_page || 15) + index + 1}
                                </TableCell>
                                <TableCell>
                                    <div className="flex items-center gap-3">
                                        {location.image ? (
                                            <img src={location.image} alt={location.name} className="h-9 w-9 shrink-0 rounded-br8 object-cover" />
                                        ) : (
                                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-br8 bg-cGray100 dark:bg-cDarkView">
                                                <MapPin size={14} className="text-cTextLightGray" />
                                            </div>
                                        )}
                                        <div className="min-w-0">
                                            <div className="font-medium text-cMainBlack dark:text-white">{location.name}</div>
                                        </div>
                                    </div>
                                </TableCell>
                                <TableCell>
                                    <button
                                        type="button"
                                        disabled={!Number(location.children_count || 0)}
                                        className={`text-sm ${Number(location.children_count || 0) ? "font-medium text-cPrimary600 hover:underline" : "cursor-default text-cTextLightGray"}`}
                                        onClick={() => openChildren(location)}
                                    >
                                        {Number(location.children_count || 0)}
                                    </button>
                                </TableCell>
                                <TableCell>
                                    <span className={`rounded-full px-2 py-0.5 text-xs ${location.status ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-500"}`}>
                                        {location.status ? "active" : "inactive"}
                                    </span>
                                </TableCell>
                                <TableCell className="text-right">
                                    <div className="flex justify-end gap-2">
                                        {canLocationAction("edit", location) ? (
                                            <TableEditButton onClick={() => editLocation(location)} />
                                        ) : null}
                                        {canLocationAction("delete", location) ? (
                                            <TableDeleteButton
                                                disabled={Number(location.children_count || 0) > 0}
                                                title={Number(location.children_count || 0) > 0 ? "Move or delete child locations first" : "Delete location"}
                                                onClick={() => deleteLocation(location)}
                                            />
                                        ) : null}
                                    </div>
                                </TableCell>
                            </TableRow>
                        )) : (
                            <TableRow>
                                <TableCell colSpan={tableColumnCount} className="py-10 text-center text-cTextLightGray">No locations found.</TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
                <DataTablePagination
                    type="paginate"
                    meta={meta}
                    page={page}
                    setPage={setPage}
                    loading={loading}
                    perPage={meta.per_page || 15}
                />
            </div>

            <Dialog open={formModalOpen} onOpenChange={(open) => { if (!open) closeFormModal(); }}>
                <DialogContent className="max-h-[90vh]  overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>{editingId ? "Edit Location" : "Add Location"}</DialogTitle>
                    </DialogHeader>

                    <form id="location-form" onSubmit={submit} className="space-y-4">
                        <div className="grid gap-3">
                            <label className={labelClass}>
                                <span>Name *</span>
                                <input className={inputClass} value={form.name} onChange={(event) => set("name", event.target.value)} placeholder="Enter location name" required />
                            </label>
                            <label className={labelClass}>
                                <span>Location type *</span>
                                <select className={inputClass} value={form.type} onChange={(event) => changeLocationType(event.target.value)} required>
                                    {locationTypes.map((type) => (
                                        <option key={type.value} value={type.value}>{type.label}</option>
                                    ))}
                                </select>
                            </label>
                            {form.type !== "country" ? <div
                                className={labelClass}
                                onBlur={(event) => {
                                    if (!event.currentTarget.contains(event.relatedTarget)) {
                                        setParentPickerOpen(false);
                                    }
                                }}
                            >
                                <span>Parent *</span>
                                <div className="relative">
                                    <input
                                        className={inputClass}
                                        value={parentSearch}
                                        onChange={(event) => {
                                            setParentSearch(event.target.value);
                                            setParentPickerOpen(true);
                                        }}
                                        onFocus={() => setParentPickerOpen(true)}
                                        placeholder={selectedParent ? formatParentName(selectedParent) : "Search parent location..."}
                                    />
                                    {parentPickerOpen ? (
                                        <div className="absolute left-0 right-0 z-20 mt-1 max-h-60 overflow-y-auto rounded-br8 border border-cGray200 bg-white py-1 shadow-sales-report dark:border-cDarkCharcoal dark:bg-cDarkCard">
                                            {parentLoading ? (
                                                <div className="px-3 py-2 text-sm text-cTextLightGray">Loading parent locations...</div>
                                            ) : null}
                                            {parentOptions.map((location) => (
                                                <button
                                                    key={location.id}
                                                    type="button"
                                                    className={`block w-full px-3 py-2 text-left hover:bg-cGray50 dark:hover:bg-cDarkView ${String(form.parent_id) === String(location.id) ? "bg-cGray100 dark:bg-cDarkView" : ""}`}
                                                    onClick={() => {
                                                        set("parent_id", String(location.id));
                                                        setParentSearch("");
                                                        setParentPickerOpen(false);
                                                    }}
                                                >
                                                    <span className={`block text-sm font-medium ${String(form.parent_id) === String(location.id) ? "text-cPrimary600" : "text-cMainBlack dark:text-white"}`}>
                                                        {location.name}
                                                    </span>
                                                    {[location.parent?.name, location.parent?.parent?.name].filter(Boolean).length ? (
                                                        <span className="block text-xs text-cTextLightGray">
                                                            {[location.parent?.name, location.parent?.parent?.name].filter(Boolean).join(" / ")}
                                                        </span>
                                                    ) : null}
                                                </button>
                                            ))}
                                            {parentSearch && !parentLoading && parentOptions.length === 0 ? (
                                                <div className="px-3 py-2 text-sm text-cTextLightGray">No matching parent locations</div>
                                            ) : null}
                                        </div>
                                    ) : null}
                                </div>
                                <div className="text-xs font-normal text-cTextLightGray">
                                    {selectedParent ? `Selected: ${formatParentName(selectedParent)}` : "Select a parent location"}
                                </div>
                            </div> : null}

                            <ImagePickerControl
                                label="Image"
                                value={form.image}
                                uploadText="Upload Image"
                                mode="default"
                                onChange={(value) => set("image", value)}
                            />
                        </div>

                        <label className={labelClass}>
                            <span>Status</span>
                            <select className={inputClass} value={form.status ? "active" : "inactive"} onChange={(event) => set("status", event.target.value === "active")}>
                                <option value="active">Active</option>
                                <option value="inactive">Inactive</option>
                            </select>
                        </label>

                        <div className="hidden space-y-4 rounded-br8 border border-cGray100 p-3 mt-4 dark:border-cDarkCharcoal">
                            <div className="grid gap-3 grid-cols-2">
                                <label className={labelClass}>
                                    <span>Country code</span>
                                    <input className={inputClass} value={form.country_code} onChange={(event) => set("country_code", event.target.value.toUpperCase())} placeholder="Enter country code" />
                                </label>
                                <label className={labelClass}>
                                    <span>Timezone</span>
                                    <input className={inputClass} value={form.timezone} onChange={(event) => set("timezone", event.target.value)} placeholder="Asia/Dhaka" />
                                </label>
                                <label className={labelClass}>
                                    <span>Currency</span>
                                    <input className={inputClass} value={form.currency_code} onChange={(event) => set("currency_code", event.target.value.toUpperCase())} placeholder="BDT" />
                                </label>
                                <label className={labelClass}>
                                    <span>Phone code</span>
                                    <input className={inputClass} value={form.phone_code} onChange={(event) => set("phone_code", event.target.value)} placeholder="+880" />
                                </label>
                                <label className={labelClass}>
                                    <span>Postal code</span>
                                    <input className={inputClass} value={form.postal_code} onChange={(event) => set("postal_code", event.target.value)} placeholder="4700" />
                                </label>

                                <label className={labelClass}>
                                    <span>Latitude</span>
                                    <input type="number" step="any" className={inputClass} value={form.latitude} onChange={(event) => set("latitude", event.target.value)} placeholder="21.4272" />
                                </label>
                                <label className={labelClass}>
                                    <span>Longitude</span>
                                    <input type="number" step="any" className={inputClass} value={form.longitude} onChange={(event) => set("longitude", event.target.value)} placeholder="92.0058" />
                                </label>
                            </div>

                            <div>
                                <label className={labelClass}>
                                    <span>Description</span>
                                    <textarea className={inputClass} rows={3} value={form.description} onChange={(event) => set("description", event.target.value)} placeholder="Destination/location details" />
                                </label>
                            </div>
                        </div>
                    </form>

                    <DialogFooter>
                        <CancelButton type="button" onClick={closeFormModal}>
                            Cancel
                        </CancelButton>
                        <Button type="submit" form="location-form" disabled={saving || !canSaveLocation} className="gap-2 bg-green-600 text-white hover:bg-green-700">
                            <Save size={15} /> {saving ? "Saving..." : editingId ? "Update Location" : "Create Location"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <ConfirmAlertModal
                alertModalContent={confirmModal.alertModalContent}
                handleAlertConfirm={confirmModal.handleAlertConfirm}
                handleAlertClose={confirmModal.handleAlertClose}
            />
        </div>
    );
}
