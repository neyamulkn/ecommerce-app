import { Search, Tags, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { moduleCategoryService } from "@backend/services/moduleCategoryService";

const defaultInputClass = "common-input-text min-h-10 w-full rounded-br8 border border-cGray200 bg-white px-3 py-2 text-sm leading-5 outline-none transition-all duration-200 focus:border-cPrimary600 dark:border-cDarkCharcoal dark:bg-cDarkView";
const errorClass = "mt-1 block text-xs text-red-600";
const emptyCategories = [];
const idValue = (value) => (value === null || value === undefined ? "" : String(value));

const categoryParent = (category, categoryLookup) => {
    const parentId = idValue(category?.parent_id ?? category?.parent?.id);

    return (parentId && categoryLookup?.get(parentId)) || category?.parent || null;
};

export const formatCategoryPath = (category, categoryLookup = null) => {
    if (!category) return "";
    if (category.hierarchy_path) return category.hierarchy_path;

    const names = [];
    let current = category;
    const seenIds = new Set();

    while (current?.name && !seenIds.has(current.id)) {
        names.push(current.name);
        seenIds.add(current.id);
        current = categoryParent(current, categoryLookup);
    }

    return names.join(" / ") || category.name || "";
};

const hierarchySortedCategories = (categories) => {
    const categoryLookup = new Map(categories.map((category) => [idValue(category.id), category]));

    return categories
        .map((category, originalIndex) => {
            const lineage = [];
            let current = category;
            const seenIds = new Set();

            while (current?.name && !seenIds.has(idValue(current.id))) {
                lineage.unshift(current);
                seenIds.add(idValue(current.id));
                current = categoryParent(current, categoryLookup);
            }

            const sortKey = lineage
                .map((item) => `${String(Number(item.sort_order) || 0).padStart(10, "0")}:${item.name.toLocaleLowerCase()}`)
                .join("\u0000");

            return {
                category,
                depth: Math.max(lineage.length - 1, 0),
                ancestorIds: lineage.slice(0, -1).map((item) => idValue(item.id)),
                path: formatCategoryPath(category, categoryLookup),
                sortKey,
                originalIndex,
            };
        })
        .sort((left, right) => left.sortKey.localeCompare(right.sortKey) || left.originalIndex - right.originalIndex);
};

const categoriesWithAncestors = (categories) => {
    const map = new Map();

    const addCategory = (category) => {
        if (!category) return;
        addCategory(category.parent);
        map.set(idValue(category.id), category);
    };

    categories.forEach(addCategory);

    return Array.from(map.values());
};

const mergeCategories = (...groups) => {
    const map = new Map();

    groups.flat().filter(Boolean).forEach((category) => {
        map.set(String(category.id), category);
    });

    return Array.from(map.values());
};

export default function CategoryPicker({
    value,
    onChange,
    module,
    label = "Category",
    name = "category_id",
    placeholder = "Search category...",
    inputClassName = defaultInputClass,
    initialOptions = emptyCategories,
    error = null,
    required = false,
    disabled = false,
    allowClear = true,
    minSearchLength = 1,
    treeView = false,
}) {
    const [search, setSearch] = useState("");
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [treeLoaded, setTreeLoaded] = useState(false);
    const [categories, setCategories] = useState(initialOptions || []);
    const stableInitialOptions = useMemo(() => initialOptions || emptyCategories, [initialOptions]);

    const selectedCategory = useMemo(
        () => mergeCategories(categories, stableInitialOptions).find((category) => idValue(category.id) === idValue(value)) || null,
        [categories, stableInitialOptions, value],
    );
    const selectedLabel = formatCategoryPath(selectedCategory);
    const treeCategories = useMemo(() => treeView ? categoriesWithAncestors(categories) : categories, [categories, treeView]);
    const categoryOptions = useMemo(() => hierarchySortedCategories(treeCategories), [treeCategories]);
    const visibleCategoryOptions = useMemo(() => {
        if (!treeView) return categoryOptions;

        const searchTerm = search.trim().toLocaleLowerCase();
        if (searchTerm) {
            const directlyMatchedIds = new Set(
                categoryOptions
                    .filter(({ category, path }) => `${category.name} ${category.slug || ""} ${path}`.toLocaleLowerCase().includes(searchTerm))
                    .map(({ category }) => idValue(category.id)),
            );
            const includedIds = new Set();

            categoryOptions.forEach(({ category, ancestorIds }) => {
                const categoryId = idValue(category.id);
                if (directlyMatchedIds.has(categoryId) || ancestorIds.some((ancestorId) => directlyMatchedIds.has(ancestorId))) {
                    includedIds.add(categoryId);
                    ancestorIds.forEach((ancestorId) => includedIds.add(ancestorId));
                }
            });

            return categoryOptions.filter(({ category }) => includedIds.has(idValue(category.id)));
        }

        return categoryOptions;
    }, [categoryOptions, search, treeView]);

    useEffect(() => {
        setCategories((current) => mergeCategories(current, stableInitialOptions));
    }, [stableInitialOptions]);

    useEffect(() => {
        if (!treeView) return;
        setTreeLoaded(false);
    }, [module, treeView]);

    useEffect(() => {
        if (disabled) return undefined;
        if (treeView && treeLoaded) return undefined;

        const searchTerm = treeView ? "" : search.trim();

        if (searchTerm.length > 0 && searchTerm.length < minSearchLength) {
            setCategories(stableInitialOptions);
            setLoading(false);
            return undefined;
        }

        const timer = window.setTimeout(async () => {
            setLoading(true);

            try {
                const response = await moduleCategoryService.options({
                    module: module || undefined,
                    search: searchTerm || undefined,
                    include_id: value || undefined,
                    tree: treeView ? 1 : undefined,
                    limit: 50,
                });
                setCategories(mergeCategories(response.data?.data?.categories || [], stableInitialOptions));
                if (treeView) setTreeLoaded(true);
            } catch {
                setCategories((current) => mergeCategories(current, stableInitialOptions));
            } finally {
                setLoading(false);
            }
        }, 250);

        return () => window.clearTimeout(timer);
    }, [disabled, minSearchLength, module, search, stableInitialOptions, treeLoaded, treeView, value]);

    const selectCategory = (category) => {
        onChange?.(idValue(category.id), category);
        setSearch("");
        setOpen(false);
    };

    const clearSelection = () => {
        onChange?.("", null);
        setSearch("");
        setOpen(false);
    };

    return (
        <div
            className="space-y-1.5"
            onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) {
                    setOpen(false);
                }
            }}
        >
            {label ? (
                <label className="block text-fs14 font-medium text-cGray700 dark:text-cGray300" htmlFor={`${name}_search`}>
                    {label}
                    {required ? <span className="ml-1 text-red-500">*</span> : null}
                </label>
            ) : null}

            <input type="hidden" name={name} value={idValue(selectedCategory?.id ?? value)} required={required} data-error={`${label} is required`} readOnly />

            <div className="relative">
                <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-cTextLightGray" />
                <input
                    id={`${name}_search`}
                    type="text"
                    className={`${inputClassName} pl-9 pr-10`}
                    value={open ? (search || selectedLabel) : selectedLabel}
                    disabled={disabled}
                    onChange={(event) => {
                        setSearch(event.target.value);
                        setOpen(true);
                    }}
                    onFocus={(event) => {
                        const input = event.currentTarget;
                        setSearch("");
                        setOpen(true);
                        window.requestAnimationFrame(() => input?.select());
                    }}
                    placeholder={selectedLabel || placeholder}
                    autoComplete="off"
                />
                {allowClear && value ? (
                    <button
                        type="button"
                        className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-br8 text-cTextLightGray hover:bg-cGray100 hover:text-cMainBlack dark:hover:bg-cDarkView dark:hover:text-white"
                        onClick={clearSelection}
                    >
                        <X size={15} />
                    </button>
                ) : null}

                {open ? (
                    <div className="absolute left-0 right-0 z-30 mt-1 max-h-72 overflow-y-auto rounded-br8 border border-cGray200 bg-white py-1 shadow-sales-report dark:border-cDarkCharcoal dark:bg-cDarkCard">
                        {loading ? <div className="px-3 py-2 text-sm text-cTextLightGray">Loading categories...</div> : null}
                        {!loading && search.trim().length >= minSearchLength && visibleCategoryOptions.length === 0 ? (
                            <div className="px-3 py-2 text-sm text-cTextLightGray">No categories found.</div>
                        ) : null}
                        {visibleCategoryOptions.map(({ category, depth, path }) => {
                            const isSelected = idValue(category.id) === idValue(value);

                            return (
                                <div
                                    key={category.id}
                                    data-category-id={idValue(category.id)}
                                    className={`flex w-full items-center pr-2 text-sm hover:bg-cGray50 dark:hover:bg-cDarkView ${isSelected ? "bg-cPrimary50 text-cPrimary600 dark:bg-cDarkView" : "text-cMainBlack dark:text-white"}`}
                                    style={{ paddingLeft: treeView ? "8px" : "12px" }}
                                >
                                    {treeView && depth > 0 ? (
                                        <span className="relative h-8 shrink-0" style={{ width: `${depth * 12}px` }} aria-hidden="true">
                                            {Array.from({ length: depth }, (_, index) => (
                                                <span
                                                    key={index}
                                                    className="absolute inset-y-0 border-l border-dashed border-cGray300 dark:border-cDarkCharcoal"
                                                    style={{ left: `${(index + 1) * 12}px` }}
                                                />
                                            ))}
                                        </span>
                                    ) : null}
                                    {treeView ? (
                                        <span className="relative block size-3 shrink-0" aria-hidden="true">
                                            {depth > 0 ? <span className="absolute left-0 top-1/2 w-full border-t border-dashed border-cGray300 dark:border-cDarkCharcoal" /> : null}
                                            <span className={`absolute right-0 top-1/2 size-1 -translate-y-1/2 translate-x-1/2 rounded-full ${isSelected ? "bg-cPrimary600" : "bg-cGray300 dark:bg-cDarkCharcoal"}`} />
                                        </span>
                                    ) : <Tags size={15} className="mr-2 shrink-0 text-cTextLightGray" />}
                                    <button
                                        type="button"
                                        aria-pressed={isSelected}
                                        className={`flex min-w-0 flex-1 items-center gap-2 py-1 text-left ${treeView ? "pl-1" : ""}`}
                                        onClick={() => selectCategory({ ...category, hierarchy_path: path })}
                                    >
                                        {!treeView ? <Tags size={14} className="shrink-0 text-cTextLightGray" /> : null}
                                        <span className="block truncate font-medium"> {category.name}</span>
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                ) : null}
            </div>

            {error ? <span className={errorClass}>{error}</span> : null}
        </div>
    );
}
