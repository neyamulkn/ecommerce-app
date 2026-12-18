import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, useDroppable, useSensor, useSensors } from "@dnd-kit/core";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { ChevronDown, ChevronRight, GripVertical, Layers3, LoaderCircle, Plus, Save, SquarePen, Trash2, TriangleAlert } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import InputSelect from "@backend/components/input/InputSelect";
import { Button } from "@backend/components/ui/button";
import { Card, CardContent } from "@backend/components/ui/card";
import { Checkbox } from "@backend/components/ui/checkbox";
import { Input } from "@backend/components/ui/input";
import DynamicIcon from "@backend/helpers/DynamicIcon";
import { AppModal } from "@backend/modal/AppModal";
import { IconManager } from "@backend/modal/IconManager";
import { moduleManagerService } from "@backend/package-manager/services/moduleManagerService";
import { toastNotify } from "@backend/utils/toast";

const INDENT = 28;
const NO_GROUP_VALUE = "__no_group__";
const NO_PAGE_VALUE = "__no_page__";
const DESTINATION_REQUIRED_VALUE = "__destination_required__";
const CUSTOM_LINK_VALUE = "__custom_link__";
const FRONTEND_PAGE_PREFIX = "frontend:";
const CUSTOM_LINK_PREFIX = "custom:";

const emptySidebarItemDraft = {
    id: null,
    slug: "",
    name: "",
    icon: "",
    route: "",
    page: "",
    sidebar_group: "",
    parent_id: null,
    sort_order: 0,
    show_in_sidebar: true,
    is_active: true,
    is_custom_item: true,
    can_delete: false,
};

function slugify(value) {
    return String(value || "")
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
}

function normalizeGroupName(value) {
    return String(value || "").trim();
}

function isUngroupedGroup(value) {
    return normalizeGroupName(value).toUpperCase() === "UNGROUPED";
}

function payloadGroupTitle(value) {
    const groupName = normalizeGroupName(value);

    return !groupName || isUngroupedGroup(groupName) ? null : groupName;
}

function groupDropId(groupName) {
    return `sidebar-group:${slugify(groupName)}`;
}

function getDropPlacement(active, over) {
    if (!over || over.data.current?.type === "group") {
        return "inside";
    }

    const activeRect = active.rect.current.translated || active.rect.current.initial;
    const activeCenter = activeRect ? activeRect.top + (activeRect.height / 2) : 0;
    const overCenter = over.rect.top + (over.rect.height / 2);

    return activeCenter > overCenter ? "after" : "before";
}

function pageRoute(slug) {
    return `${FRONTEND_PAGE_PREFIX}/${String(slug || "").replace(/^\/+/, "")}`;
}

function pageSlugFromRoute(route) {
    const value = String(route || "");

    if (!value.startsWith(FRONTEND_PAGE_PREFIX)) {
        return "";
    }

    return value.slice(FRONTEND_PAGE_PREFIX.length).replace(/^\/+/, "");
}

function customLinkRoute(value) {
    return `${CUSTOM_LINK_PREFIX}${String(value || "").trim()}`;
}

function customLinkFromRoute(route) {
    const value = String(route || "");

    if (value.startsWith(CUSTOM_LINK_PREFIX)) {
        return value.slice(CUSTOM_LINK_PREFIX.length);
    }

    return value.startsWith(FRONTEND_PAGE_PREFIX) ? "" : value;
}

function hasMenuDestination(module) {
    if (module?.page || pageSlugFromRoute(module?.route)) {
        return true;
    }

    const route = String(module?.route || "").trim();

    if (!route) {
        return false;
    }

    const customLink = customLinkFromRoute(route).trim();

    return customLink !== "" && customLink !== "#";
}

function normalizeModuleDraft(module) {
    if (!module) {
        return null;
    }

    return {
        id: module.id,
        slug: module.slug || "",
        name: module.name || "",
        icon: module.icon || "",
        route: module.route || "",
        page: module.page || "",
        sidebar_group: module.sidebar_group || "",
        parent_id: module.parent_id ?? null,
        sort_order: module.sort_order ?? 0,
        show_in_sidebar: Boolean(module.show_in_sidebar),
        is_active: Boolean(module.is_active),
        is_custom_item: Boolean(module.is_custom_item),
        can_delete: Boolean(module.can_delete),
    };
}

function flattenModules(nodes = [], depth = 0, output = [], inheritedGroup = null) {
    nodes.forEach((module) => {
        const sidebarGroup = module.sidebar_group ?? inheritedGroup ?? "";

        output.push({
            id: module.id,
            slug: module.slug,
            name: module.name,
            label: module.name,
            icon: module.icon,
            route: module.route,
            page: module.page,
            sidebar_group: sidebarGroup,
            module_for: module.module_for,
            parent_id: module.parent_id,
            sort_order: module.sort_order,
            is_active: Boolean(module.is_active),
            show_in_sidebar: Boolean(module.show_in_sidebar),
            is_custom_item: Boolean(module.is_custom_item),
            can_delete: Boolean(module.can_delete),
            depth,
        });

        if (Array.isArray(module.children) && module.children.length > 0) {
            flattenModules(module.children, depth + 1, output, sidebarGroup);
        }
    });

    return output;
}

function rebuildHierarchy(flatItems) {
    const stack = [];

    return flatItems.map((item) => {
        while (stack.length > 0 && stack[stack.length - 1].depth >= item.depth) {
            stack.pop();
        }

        const parent_id = stack.length > 0 ? stack[stack.length - 1].id : null;
        stack.push(item);

        return {
            ...item,
            parent_id,
        };
    });
}

function normalizeSortOrder(flatItems) {
    const counters = new Map();

    return flatItems.map((item) => {
        const key = item.parent_id ?? "root";
        const sort_order = (counters.get(key) ?? 0) + 1;

        counters.set(key, sort_order);

        return {
            ...item,
            sort_order,
        };
    });
}

function extractModules(response) {
    const groups = response?.data?.data?.groups || response?.data?.groups;

    if (Array.isArray(groups)) {
        return groups.flatMap((group) => (
            (group.items || []).map((module) => ({
                ...module,
                sidebar_group: module.sidebar_group || (isUngroupedGroup(group.title) ? "" : group.title) || "",
            }))
        ));
    }

    return response?.data?.data?.modules || response?.data?.modules || [];
}

function buildGroupedPayload(flatItems) {
    const normalizedItems = normalizeSortOrder(rebuildHierarchy(flatItems));
    const nodeMap = new Map();
    const groups = [];
    const groupMap = new Map();

    normalizedItems.forEach((item) => {
        nodeMap.set(item.id, {
            id: item.id,
            parent_id: item.parent_id ?? null,
            sort_order: item.sort_order,
            children: [],
        });
    });

    normalizedItems.forEach((item) => {
        const node = nodeMap.get(item.id);

        if (item.parent_id && nodeMap.has(item.parent_id)) {
            nodeMap.get(item.parent_id).children.push(node);

            return;
        }

        const title = payloadGroupTitle(item.sidebar_group) || "UNGROUPED";

        if (!groupMap.has(title)) {
            const group = {
                title: payloadGroupTitle(title),
                items: [],
            };

            groupMap.set(title, group);
            groups.push(group);
        }

        groupMap.get(title).items.push(node);
    });

    return groups.filter((group) => group.items.length > 0);
}

function buildVisibleRows(modules, collapsedIds = [], collapsedGroups = []) {
    const rows = [];
    const shownGroups = new Set();
    const hidden = new Set();
    const collapsedSet = new Set(collapsedIds);
    const collapsedGroupSet = new Set(collapsedGroups);
    let groupNumber = 0;

    modules.forEach((module, index) => {
        if (!collapsedSet.has(module.id)) {
            return;
        }

        for (let cursor = index + 1; cursor < modules.length; cursor += 1) {
            if (modules[cursor].depth <= module.depth) {
                break;
            }

            hidden.add(modules[cursor].id);
        }
    });

    modules.forEach((module) => {
        const groupName = normalizeGroupName(module.sidebar_group);
        const groupCollapsed = groupName && collapsedGroupSet.has(groupName);

        if (groupName && module.depth === 0 && !shownGroups.has(groupName)) {
            shownGroups.add(groupName);
            groupNumber += 1;

            rows.push({
                type: "group",
                id: groupDropId(groupName),
                name: groupName,
                number: groupNumber,
                collapsed: groupCollapsed,
            });
        }

        if (groupCollapsed || hidden.has(module.id)) {
            return;
        }

        rows.push({
            type: "module",
            id: module.id,
            module,
        });
    });

    return rows;
}

function getGroupOptions(modules) {
    const groups = [];

    modules.forEach((module) => {
        const groupName = normalizeGroupName(module.sidebar_group);

        if (groupName && !isUngroupedGroup(groupName) && !groups.includes(groupName)) {
            groups.push(groupName);
        }
    });

    return groups;
}

function getGroupOrder(modules) {
    const groups = [];

    modules.forEach((module) => {
        const groupName = payloadGroupTitle(module.sidebar_group) || "UNGROUPED";

        if (module.depth === 0 && !groups.includes(groupName)) {
            groups.push(groupName);
        }
    });

    return groups;
}

function branchIdsFor(flatItems, rootId) {
    const rootIndex = flatItems.findIndex((module) => module.id === rootId);

    if (rootIndex === -1) {
        return [];
    }

    const ids = [rootId];
    const rootDepth = flatItems[rootIndex].depth;

    for (let index = rootIndex + 1; index < flatItems.length; index += 1) {
        if (flatItems[index].depth <= rootDepth) {
            break;
        }

        ids.push(flatItems[index].id);
    }

    return ids;
}

function collapsibleModuleIds(flatItems) {
    return flatItems
        .filter((module, index) => flatItems[index + 1]?.depth > module.depth)
        .map((module) => module.id);
}

export default function SidebarMenuManager() {
    const [modules, setModules] = useState([]);
    const [pages, setPages] = useState([]);
    const [loadingPages, setLoadingPages] = useState(false);
    const [selectedId, setSelectedId] = useState(null);
    const [draft, setDraft] = useState(null);
    const [loading, setLoading] = useState(true);
    const [savingTree, setSavingTree] = useState(false);
    const [savingItem, setSavingItem] = useState(false);
    const [deletingItem, setDeletingItem] = useState(false);
    const [treeDirty, setTreeDirty] = useState(false);
    const [treeRevision, setTreeRevision] = useState(0);
    const [treeSaveError, setTreeSaveError] = useState(false);
    const [activeDragId, setActiveDragId] = useState(null);
    const [dropHint, setDropHint] = useState(null);
    const [itemDirty, setItemDirty] = useState(false);
    const [collapsedIds, setCollapsedIds] = useState([]);
    const [collapsedGroups, setCollapsedGroups] = useState([]);
    const [editModalOpen, setEditModalOpen] = useState(false);
    const [itemModalMode, setItemModalMode] = useState("edit");
    const [deleteItemModalOpen, setDeleteItemModalOpen] = useState(false);
    const [iconPickerOpen, setIconPickerOpen] = useState(false);

    const [groupModalOpen, setGroupModalOpen] = useState(false);
    const [editingGroupName, setEditingGroupName] = useState(null);
    const [groupDraft, setGroupDraft] = useState({
        name: "",
        order: 1,
        menu_ids: [],
    });
    const [removeGroupModalOpen, setRemoveGroupModalOpen] = useState(false);
    const [removeGroupTarget, setRemoveGroupTarget] = useState(NO_GROUP_VALUE);
    const initialTreeStateAppliedRef = useRef(false);
    const treeRevisionRef = useRef(0);

    const sensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor));

    const fetchModules = useCallback(async () => {
        setLoading(true);

        try {
            const response = await moduleManagerService.sidebarMenus();
            const flatModules = flattenModules(extractModules(response));

            setModules(flatModules);
            setSelectedId((currentId) => {
                if (currentId && flatModules.some((module) => module.id === currentId)) {
                    return currentId;
                }

                return null;
            });

            if (!initialTreeStateAppliedRef.current) {
                setCollapsedIds(collapsibleModuleIds(flatModules));
                initialTreeStateAppliedRef.current = true;
            }

            setTreeDirty(false);
            setTreeSaveError(false);
        } catch (error) {
            console.error("Failed to load sidebar menus:", error);
            toastNotify.error("Failed to load sidebar menus.");
        } finally {
            setLoading(false);
        }
    }, []);

    const fetchPages = useCallback(async () => {
        setLoadingPages(true);

        try {
            const response = await moduleManagerService.pages();
            setPages(response?.data?.pages || []);
        } catch (error) {
            console.error("Failed to load pages:", error);
            toastNotify.error("Failed to load pages.");
        } finally {
            setLoadingPages(false);
        }
    }, []);

    useEffect(() => {
        fetchModules();
        fetchPages();
    }, [fetchModules, fetchPages]);

    useEffect(() => {
        const currentModule = modules.find((module) => module.id === selectedId) || null;

        setDraft(normalizeModuleDraft(currentModule));
        setItemDirty(false);
    }, [modules, selectedId]);

    const selectedModule = useMemo(
        () => modules.find((module) => module.id === selectedId) || null,
        [modules, selectedId]
    );

    const visibleRows = useMemo(
        () => buildVisibleRows(modules, collapsedIds, collapsedGroups),
        [collapsedGroups, collapsedIds, modules]
    );
    const visibleModules = useMemo(
        () => visibleRows.filter((row) => row.type === "module").map((row) => row.module),
        [visibleRows]
    );
    const visibleModuleIds = useMemo(() => visibleModules.map((module) => module.id), [visibleModules]);
    const activeDragModule = useMemo(
        () => modules.find((module) => module.id === activeDragId) || null,
        [activeDragId, modules]
    );
    const groupOptions = useMemo(() => getGroupOptions(modules), [modules]);
    const groupOrder = useMemo(() => getGroupOrder(modules), [modules]);
    const pageOptions = useMemo(
        () => pages.filter((page) => page?.slug),
        [pages]
    );

    const topLevelMenuOptions = useMemo(
        () => modules.filter((module) => module.depth === 0),
        [modules]
    );

    const hasChildrenMap = useMemo(() => {
        const map = {};

        modules.forEach((module, index) => {
            map[module.id] = Boolean(modules[index + 1]?.depth > module.depth);
        });

        return map;
    }, [modules]);

    const markTreeChanged = useCallback(() => {
        treeRevisionRef.current += 1;
        setTreeRevision(treeRevisionRef.current);
        setTreeDirty(true);
        setTreeSaveError(false);
    }, []);

    const handleDragEnd = useCallback(({ active, over }) => {
        setActiveDragId(null);
        setDropHint(null);

        if (!over || active.data.current?.type !== "module") {
            return;
        }

        const placement = getDropPlacement(active, over);

        setModules((current) => {
            const oldIndex = current.findIndex((module) => module.id === active.id);

            if (oldIndex === -1) {
                return current;
            }

            const dragged = current[oldIndex];
            const branchIds = new Set(branchIdsFor(current, dragged.id));
            const branch = current.filter((module) => branchIds.has(module.id));

            if (dragged.depth === 0) {
                const rootModules = current.filter((module) => module.depth === 0);
                const activeRootIndex = rootModules.findIndex((module) => module.id === dragged.id);
                let targetGroup = dragged.sidebar_group || "";
                let targetRootIndex = activeRootIndex;
                let insertionIndex = activeRootIndex;

                if (over.data.current?.type === "group") {
                    targetGroup = over.data.current.groupName || "";
                    const targetGroupRootIndexes = rootModules
                        .map((module, index) => ({ module, index }))
                        .filter(({ module }) => normalizeGroupName(module.sidebar_group) === normalizeGroupName(targetGroup))
                        .map(({ index }) => index);

                    targetRootIndex = targetGroupRootIndexes.length > 0
                        ? targetGroupRootIndexes[targetGroupRootIndexes.length - 1]
                        : rootModules.length - 1;
                    insertionIndex = targetRootIndex + 1;
                } else if (over.data.current?.type === "module") {
                    const overModule = current.find((module) => module.id === over.id);

                    if (!overModule || branchIds.has(overModule.id)) {
                        return current;
                    }

                    let targetRoot = overModule;

                    while (targetRoot.parent_id) {
                        const parent = current.find((module) => module.id === targetRoot.parent_id);

                        if (!parent) {
                            break;
                        }

                        targetRoot = parent;
                    }

                    targetGroup = targetRoot.sidebar_group || "";
                    targetRootIndex = rootModules.findIndex((module) => module.id === targetRoot.id);
                    insertionIndex = targetRootIndex + (placement === "after" ? 1 : 0);
                } else {
                    return current;
                }

                if (targetRootIndex === -1) {
                    return current;
                }

                const reorderedRoots = rootModules.filter((module) => module.id !== dragged.id);
                const normalizedInsertionIndex = activeRootIndex < insertionIndex
                    ? insertionIndex - 1
                    : insertionIndex;
                const updatedRootBranch = branch.map((module) => ({
                    ...module,
                    sidebar_group: targetGroup,
                }));
                const branchMap = new Map();

                rootModules.forEach((rootModule) => {
                    const ids = new Set(branchIdsFor(current, rootModule.id));
                    branchMap.set(
                        rootModule.id,
                        rootModule.id === dragged.id
                            ? updatedRootBranch
                            : current.filter((module) => ids.has(module.id))
                    );
                });

                reorderedRoots.splice(Math.max(0, Math.min(normalizedInsertionIndex, reorderedRoots.length)), 0, {
                    ...dragged,
                    sidebar_group: targetGroup,
                });

                markTreeChanged();

                return rebuildHierarchy(reorderedRoots.flatMap((rootModule) => branchMap.get(rootModule.id) || []));
            }

            if (over.data.current?.type !== "module") {
                toastNotify.error("Submenus can only be reordered inside their current parent menu.");

                return current;
            }

            const overModule = current.find((module) => module.id === over.id);

            if (!overModule || branchIds.has(overModule.id)) {
                return current;
            }

            if (overModule.parent_id !== dragged.parent_id || overModule.depth !== dragged.depth) {
                toastNotify.error("Submenus can only be reordered inside their current parent menu.");

                return current;
            }

            const rest = current.filter((module) => !branchIds.has(module.id));
            const overIndexInRest = rest.findIndex((module) => module.id === overModule.id);
            const insertionIndex = overIndexInRest + (placement === "after" ? 1 : 0);

            rest.splice(insertionIndex, 0, ...branch);
            markTreeChanged();

            return rebuildHierarchy(rest);
        });
    }, [markTreeChanged]);

    useEffect(() => {
        if (!treeDirty || savingTree || treeSaveError || loading) {
            return undefined;
        }

        const revisionToSave = treeRevision;
        const payload = buildGroupedPayload(modules);
        const timeoutId = window.setTimeout(async () => {
            setSavingTree(true);

            try {
                await moduleManagerService.reorderSidebarMenus(payload);

                const hasNewerChanges = treeRevisionRef.current > revisionToSave;

                setTreeDirty(hasNewerChanges);
                setTreeSaveError(false);
            } catch (error) {
                const hasNewerChanges = treeRevisionRef.current > revisionToSave;

                console.error("Failed to auto-save sidebar menu order:", error);
                setTreeDirty(true);
                setTreeSaveError(!hasNewerChanges);
                toastNotify.error(error?.response?.data?.message || "Failed to auto-save sidebar menu order.");
            } finally {
                setSavingTree(false);
            }
        }, 400);

        return () => window.clearTimeout(timeoutId);
    }, [loading, modules, savingTree, treeDirty, treeRevision, treeSaveError]);

    const toggleCollapse = (moduleId) => {
        setCollapsedIds((current) => (
            current.includes(moduleId)
                ? current.filter((id) => id !== moduleId)
                : [...current, moduleId]
        ));
    };

    const toggleGroupCollapse = (groupName) => {
        setCollapsedGroups((current) => (
            current.includes(groupName)
                ? current.filter((name) => name !== groupName)
                : [...current, groupName]
        ));
    };

    const updateDraft = (field, value) => {
        setDraft((current) => {
            if (!current) {
                return current;
            }

            return {
                ...current,
                [field]: field === "slug" ? slugify(value) : value,
            };
        });
        setItemDirty(true);
    };

    const updateDraftPage = (value) => {
        if (value === DESTINATION_REQUIRED_VALUE) {
            return;
        }

        setDraft((current) => {
            if (!current) {
                return current;
            }

            if (value === NO_PAGE_VALUE) {
                return {
                    ...current,
                    route: "",
                    page: "",
                };
            }

            if (value === CUSTOM_LINK_VALUE) {
                return {
                    ...current,
                    route: customLinkRoute(customLinkFromRoute(current.route)),
                    page: "",
                };
            }

            const selectedPage = pageOptions.find((page) => String(page.slug) === value);

            return {
                ...current,
                name: current.name || selectedPage?.name || "",
                route: pageRoute(value),
                page: value,
            };
        });
        setItemDirty(true);
    };

    const updateDraftCustomLink = (value) => {
        setDraft((current) => {
            if (!current) {
                return current;
            }

            return {
                ...current,
                route: customLinkRoute(value),
                page: "",
            };
        });
        setItemDirty(true);
    };

    const openCreateItemModal = () => {
        setItemModalMode("create");
        setDraft({
            ...emptySidebarItemDraft,
            sidebar_group: selectedModule?.sidebar_group || "",
            sort_order: modules.filter((module) => module.depth === 0).length + 1,
        });
        setItemDirty(false);
        setEditModalOpen(true);
    };

    const openEditModal = (moduleId) => {
        setItemModalMode("edit");
        setSelectedId(moduleId);
        setEditModalOpen(true);
    };

    const closeEditModal = () => {
        setEditModalOpen(false);
        setItemModalMode("edit");
        setDeleteItemModalOpen(false);
        setIconPickerOpen(false);
        setDraft(normalizeModuleDraft(selectedModule));
        setItemDirty(false);
    };

    const openCreateGroupModal = () => {
        setEditingGroupName(null);
        setGroupDraft({
            name: "",
            order: groupOrder.length + 1,
            menu_ids: [],
        });
        setGroupModalOpen(true);
    };

    const openEditGroupModal = (groupName) => {
        const normalizedGroupName = normalizeGroupName(groupName);
        const menuIds = modules
            .filter((module) => module.depth === 0 && normalizeGroupName(module.sidebar_group) === normalizedGroupName)
            .map((module) => module.id);

        setEditingGroupName(normalizedGroupName);
        setGroupDraft({
            name: normalizedGroupName,
            order: Math.max(1, groupOrder.indexOf(normalizedGroupName) + 1),
            menu_ids: menuIds,
        });
        setGroupModalOpen(true);
    };

    const closeGroupModal = () => {
        setGroupModalOpen(false);
        setEditingGroupName(null);
        setRemoveGroupModalOpen(false);
        setRemoveGroupTarget(NO_GROUP_VALUE);
        setGroupDraft({
            name: "",
            order: groupOrder.length + 1,
            menu_ids: [],
        });
    };

    const updateGroupDraftName = (value) => {
        setGroupDraft((current) => ({
            ...current,
            name: value,
        }));
    };

    const updateGroupDraftOrder = (value) => {
        const maxOrder = Math.max(1, groupOrder.length + (editingGroupName ? 0 : 1));
        const order = Math.max(1, Math.min(Number(value) || 1, maxOrder));

        setGroupDraft((current) => ({
            ...current,
            order,
        }));
    };

    const toggleGroupDraftMenu = (moduleId, checked) => {
        setGroupDraft((current) => ({
            ...current,
            menu_ids: checked
                ? [...new Set([...current.menu_ids, moduleId])]
                : current.menu_ids.filter((id) => id !== moduleId),
        }));
    };

    const saveGroupDraft = () => {
        const groupName = normalizeGroupName(groupDraft.name);

        if (!groupName) {
            toastNotify.error("Group name is required.");

            return;
        }

        if (groupDraft.menu_ids.length === 0) {
            toastNotify.error("Select at least one menu.");

            return;
        }

        setModules((current) => {
            const selectedRootIds = new Set(groupDraft.menu_ids);
            const selectedBranchIds = new Set(groupDraft.menu_ids.flatMap((moduleId) => branchIdsFor(current, moduleId)));
            const editedGroupName = normalizeGroupName(editingGroupName);
            const selectedBranches = current
                .filter((module) => selectedBranchIds.has(module.id))
                .map((module) => ({
                    ...module,
                    sidebar_group: groupName,
                    parent_id: selectedRootIds.has(module.id) ? null : module.parent_id,
                    depth: selectedRootIds.has(module.id) ? 0 : module.depth,
                }));
            const remainingModules = current
                .filter((module) => !selectedBranchIds.has(module.id))
                .map((module) => {
                    if (editedGroupName && normalizeGroupName(module.sidebar_group) === editedGroupName) {
                        return {
                            ...module,
                            sidebar_group: "",
                            parent_id: module.depth === 0 ? null : module.parent_id,
                        };
                    }

                    return module;
                });
            const groupNames = getGroupOrder([...remainingModules, ...selectedBranches])
                .filter((name) => name !== groupName);
            const orderIndex = Math.max(0, Math.min(groupDraft.order - 1, groupNames.length));

            groupNames.splice(orderIndex, 0, groupName);

            return groupNames.flatMap((name) => (
                [...remainingModules, ...selectedBranches].filter((module) => (
                    (payloadGroupTitle(module.sidebar_group) || "UNGROUPED") === name
                ))
            ));
        });

        closeGroupModal();
        markTreeChanged();

        toastNotify.success(`${editingGroupName ? "Group updated" : "Group created"}. Saving changes...`);
    };

    const openRemoveGroupModal = () => {
        const groupName = normalizeGroupName(editingGroupName);

        if (!groupName) {
            return;
        }

        const currentIndex = groupOrder.indexOf(groupName);
        const nearestGroup = groupOrder
            .slice(0, currentIndex)
            .reverse()
            .find((name) => name !== groupName && !isUngroupedGroup(name))
            || groupOrder
                .slice(currentIndex + 1)
                .find((name) => name !== groupName && !isUngroupedGroup(name));

        setRemoveGroupTarget(nearestGroup || NO_GROUP_VALUE);
        setRemoveGroupModalOpen(true);
    };

    const removeGroup = () => {
        const groupName = normalizeGroupName(editingGroupName);
        const targetGroup = removeGroupTarget === NO_GROUP_VALUE ? "" : normalizeGroupName(removeGroupTarget);

        if (!groupName) {
            return;
        }

        setModules((current) => current.map((module) => (
            normalizeGroupName(module.sidebar_group) === groupName
                ? { ...module, sidebar_group: targetGroup }
                : module
        )));
        setCollapsedGroups((current) => current.filter((name) => name !== groupName));
        setRemoveGroupModalOpen(false);
        closeGroupModal();
        markTreeChanged();

        toastNotify.success(`Group removed. Menus moved to ${targetGroup || "No group"}. Saving changes...`);
    };

    const saveItem = async () => {
        if (!draft || !itemDirty) {
            return;
        }

        if (destinationRequired && !hasValidDestination) {
            toastNotify.error("Select a website page or enter a custom link.");

            return;
        }

        setSavingItem(true);

        try {
            if (itemModalMode === "create") {
                const response = await moduleManagerService.createSidebarMenu({
                    name: draft.name,
                    icon: draft.icon || null,
                    route: draft.route || null,
                    page: draft.page || null,
                    sidebar_group: normalizeGroupName(draft.sidebar_group) || null,
                    parent_id: null,
                    sort_order: draft.sort_order || modules.length + 1,
                    show_in_sidebar: draft.show_in_sidebar,
                    is_active: draft.is_active,
                });
                const createdId = response?.data?.data?.module?.id || response?.data?.module?.id || null;

                setSelectedId(createdId);
            } else {
                if (!selectedId) {
                    return;
                }

                await moduleManagerService.updateSidebarMenu(selectedId, {
                    ...draft,
                    sidebar_group: normalizeGroupName(draft.sidebar_group) || null,
                });
            }

            await fetchModules();
            setEditModalOpen(false);
            toastNotify.success(`Sidebar menu item ${itemModalMode === "create" ? "created" : "updated"}.`);
        } catch (error) {
            console.error("Failed to save sidebar menu item:", error);
            toastNotify.error(error?.response?.data?.message || "Failed to save sidebar menu item.");
        } finally {
            setSavingItem(false);
        }
    };

    const deleteItem = async () => {
        if (!selectedId || itemModalMode !== "edit" || !draft?.can_delete) {
            return;
        }

        setDeletingItem(true);

        try {
            await moduleManagerService.deleteSidebarMenu(selectedId);
            setDeleteItemModalOpen(false);
            setEditModalOpen(false);
            setSelectedId(null);
            await fetchModules();
            toastNotify.success("Sidebar menu item deleted.");
        } catch (error) {
            console.error("Failed to delete sidebar menu item:", error);
            toastNotify.error(error?.response?.data?.message || "Failed to delete sidebar menu item.");
        } finally {
            setDeletingItem(false);
        }
    };

    const selectedParent = useMemo(
        () => modules.find((module) => module.id === draft?.parent_id) || null,
        [draft?.parent_id, modules]
    );
    const editableGroupOptions = useMemo(() => {
        const options = [...groupOptions];
        const currentGroup = normalizeGroupName(draft?.sidebar_group);

        if (currentGroup && !options.includes(currentGroup)) {
            options.push(currentGroup);
        }

        return options;
    }, [draft?.sidebar_group, groupOptions]);
    const canEditGroup = draft && (itemModalMode === "create" || !draft.parent_id);
    const selectedHasChildren = itemModalMode === "edit" && selectedId ? Boolean(hasChildrenMap[selectedId]) : false;
    const canDeleteItem = itemModalMode === "edit" && Boolean(draft?.can_delete) && !selectedHasChildren;
    const canEditLinkedPage = draft && (itemModalMode === "create" || draft.is_custom_item);
    const allowNoPage = itemModalMode === "edit" && selectedHasChildren;
    const destinationRequired = canEditLinkedPage && !allowNoPage;
    const hasValidDestination = !destinationRequired || hasMenuDestination(draft);
    const isCustomLinkSelected = Boolean(draft?.route) && !pageSlugFromRoute(draft?.route) && !draft?.page;
    const selectedPageValue = isCustomLinkSelected
        ? CUSTOM_LINK_VALUE
        : draft?.page || pageSlugFromRoute(draft?.route) || (allowNoPage ? NO_PAGE_VALUE : DESTINATION_REQUIRED_VALUE);
    const customLinkValue = isCustomLinkSelected ? customLinkFromRoute(draft?.route) : "";
    const removeTargetOptions = useMemo(
        () => groupOptions.filter((groupName) => groupName !== normalizeGroupName(editingGroupName)),
        [editingGroupName, groupOptions]
    );

    return (
        <div className="space-y-6">
            <div className="flex w-full flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
                <div className="min-w-0 flex-1">
                    <h1 className="flex gap-1 items-center text-2xl font-semibold text-foreground"><Layers3 className="size-5" /> Sidebar Menu</h1>
                    <p className="text-sm text-muted-foreground">Arrange sidebar groups and menus. Main menus can move between groups, while submenus stay under their current menu.</p>
                </div>

                <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center">
                    {(savingTree || treeSaveError || treeDirty) ? (
                        <div className="flex min-h-5 items-center sm:mr-1" aria-live="polite">
                        {savingTree ? (
                            <span className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground">
                                <LoaderCircle className="size-4 animate-spin" />
                                Saving changes...
                            </span>
                        ) : treeSaveError ? (
                            <span className="inline-flex items-center gap-2 text-xs font-medium text-destructive">
                                <TriangleAlert className="size-4" />
                                Changes not saved. Move an item to retry.
                            </span>
                        ) : treeDirty ? (
                            <span className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground">
                                <LoaderCircle className="size-4" />
                                Waiting to save...
                            </span>
                        ) : null}
                        </div>
                    ) : null}

                    <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
                        <Button type="button" variant="outline" className="whitespace-nowrap" onClick={openCreateItemModal}>
                            <Plus className="size-4" />
                            Add Menu Item
                        </Button>
                        <Button type="button" className="whitespace-nowrap" onClick={openCreateGroupModal}>
                            <Plus className="size-4" />
                            Add New Group
                        </Button>
                    </div>
                </div>
            </div>

            <Card className="relative mx-auto flex w-full max-w-6xl flex-col gap-0 py-0">
                <CardContent className="min-h-0 flex-1 p-4">
                    {loading ? (
                        <div className="space-y-3">
                            {Array.from({ length: 6 }, (_, index) => (
                                <div key={index} className="h-12 animate-pulse rounded-lg border bg-muted/30" />
                            ))}
                        </div>
                    ) : modules.length === 0 ? (
                        <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
                            No sidebar modules found.
                        </div>
                    ) : (
                        <DndContext
                            sensors={sensors}
                            modifiers={[restrictToVerticalAxis]}
                            onDragStart={({ active }) => {
                                setActiveDragId(active.id);
                                setDropHint(null);
                            }}
                            onDragOver={({ active, over }) => {
                                setDropHint(over ? {
                                    overId: over.id,
                                    placement: getDropPlacement(active, over),
                                } : null);
                            }}
                            onDragCancel={() => {
                                setActiveDragId(null);
                                setDropHint(null);
                            }}
                            onDragEnd={handleDragEnd}
                        >
                            <SortableContext items={visibleModuleIds} strategy={verticalListSortingStrategy}>
                                <div className="space-y-2">
                                    {visibleRows.map((row) => (
                                        row.type === "group" ? (
                                            <SidebarGroupTitleRow
                                                key={row.id}
                                                title={row.name}
                                                number={row.number}
                                                collapsed={row.collapsed}
                                                canAcceptDrop={!activeDragModule || activeDragModule.depth === 0}
                                                onEdit={openEditGroupModal}
                                                onToggleCollapse={toggleGroupCollapse}
                                            />
                                        ) : (
                                            <SidebarModuleRow
                                                key={row.module.id}
                                                module={row.module}
                                                canAcceptDrop={!activeDragModule
                                                    || (activeDragModule.depth === 0 && row.module.depth === 0)
                                                    || (activeDragModule.parent_id === row.module.parent_id
                                                        && activeDragModule.depth === row.module.depth)}
                                                dropPlacement={dropHint?.overId === row.module.id ? dropHint.placement : null}
                                                selected={row.module.id === selectedId}
                                                hasChildren={hasChildrenMap[row.module.id]}
                                                isCollapsed={collapsedIds.includes(row.module.id)}
                                                onSelect={setSelectedId}
                                                onEdit={openEditModal}
                                                onToggleCollapse={toggleCollapse}
                                            />
                                        )
                                    ))}
                                </div>
                            </SortableContext>
                            <DragOverlay dropAnimation={null}>
                                {activeDragModule ? <SidebarDragPreview module={activeDragModule} /> : null}
                            </DragOverlay>
                        </DndContext>
                    )}
                </CardContent>
            </Card>


            <AppModal
                openModal={groupModalOpen}
                onClose={(open) => {
                    if (!open) {
                        closeGroupModal();
                    }
                }}
                title={editingGroupName ? "Edit Group" : "Add New Group"}
                subTitle={editingGroupName ? "Update the group name, position, and assigned top-level menus." : "Create a sidebar group by assigning at least one top-level menu."}
                maxWidth="w-[min(720px,calc(100vw-2rem))]"
                footer={(
                    <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            {editingGroupName ? (
                                <Button
                                    type="button"
                                    variant="outline"
                                    className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
                                    onClick={openRemoveGroupModal}
                                >
                                    <Trash2 className="size-4" />
                                    Remove group
                                </Button>
                            ) : null}
                        </div>
                        <div className="flex justify-end gap-2">
                            <Button type="button" variant="outline" onClick={closeGroupModal}>
                                Cancel
                            </Button>
                            <Button type="button" onClick={saveGroupDraft} disabled={!groupDraft.name.trim() || groupDraft.menu_ids.length === 0}>
                                <Save className="size-4" />
                                {editingGroupName ? "Update group" : "Create group"}
                            </Button>
                        </div>
                    </div>
                )}
            >
                <div className="grid gap-4 py-1">
                    <Input
                        label="Group Name"
                        value={groupDraft.name}
                        onChange={(event) => updateGroupDraftName(event.target.value)}
                        placeholder="Example: CRM"
                        required
                    />

                    <Input
                        type="number"
                        label="Group Order"
                        value={groupDraft.order}
                        min={1}
                        max={Math.max(1, groupOrder.length + (editingGroupName ? 0 : 1))}
                        onChange={(event) => updateGroupDraftOrder(event.target.value)}
                        required
                    />

                    <div className="grid gap-2">
                        <p className="text-sm font-medium text-foreground">Select Menu</p>

                        <div className="max-h-72 overflow-y-auto rounded-xl border">
                            {topLevelMenuOptions.length === 0 ? (
                                <div className="p-4 text-sm text-muted-foreground">
                                    No top-level menus available.
                                </div>
                            ) : (
                                topLevelMenuOptions.map((module) => (
                                    <label
                                        key={module.id}
                                        className="flex cursor-pointer items-center gap-3 border-b px-4 py-3 text-sm last:border-b-0 hover:bg-muted/40"
                                    >
                                        <Checkbox
                                            checked={groupDraft.menu_ids.includes(module.id)}
                                            onCheckedChange={(checked) => toggleGroupDraftMenu(module.id, Boolean(checked))}
                                        />
                                        <span className="font-medium text-foreground">{module.name}</span>
                                        {module.sidebar_group ? (
                                            <span className="ml-auto rounded bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                                                {module.sidebar_group}
                                            </span>
                                        ) : null}
                                    </label>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            </AppModal>

            <AppModal
                openModal={removeGroupModalOpen}
                onClose={(open) => {
                    if (!open) {
                        setRemoveGroupModalOpen(false);
                    }
                }}
                title="Remove Group"
                subTitle="Choose where this group's menus should move. Menus will not be deleted."
                maxWidth="w-[min(460px,calc(100vw-2rem))]"
                footer={(
                    <div className="flex w-full justify-end gap-2">
                        <Button type="button" variant="outline" onClick={() => setRemoveGroupModalOpen(false)}>
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            onClick={removeGroup}
                        >
                            <Trash2 className="size-4" />
                            Remove group
                        </Button>
                    </div>
                )}
            >
                <div className="grid gap-4 py-1">
                    <div className="rounded-lg border bg-muted/10 p-3 text-sm">
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">Group</p>
                        <p className="mt-1 font-medium text-foreground">{editingGroupName}</p>
                    </div>

                    <div className="grid gap-2">
                        <p className="text-sm font-medium text-foreground">Move menus to</p>
                        <InputSelect
                            value={removeGroupTarget}
                            onChange={setRemoveGroupTarget}
                            placeholder="Select destination"
                            options={[
                                { value: NO_GROUP_VALUE, label: "No group" },
                                ...removeTargetOptions.map((groupName) => ({
                                    value: groupName,
                                    label: groupName,
                                })),
                            ]}
                        />
                    </div>
                </div>
            </AppModal>

            <AppModal
                openModal={editModalOpen}
                onClose={(open) => {
                    if (!open) {
                        closeEditModal();
                    }
                }}
                title={itemModalMode === "create" ? "Add Menu Item" : "Edit Sidebar Item"}
                subTitle={itemModalMode === "create" ? "Create a top-level sidebar menu item." : selectedParent ? `Submenu of ${selectedParent.name}` : "Top level menu"}
                maxWidth="w-[min(560px,calc(100vw-2rem))]"
                footer={(
                    <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            {canDeleteItem ? (
                                <Button
                                    type="button"
                                    variant="outline"
                                    className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
                                    onClick={() => setDeleteItemModalOpen(true)}
                                >
                                    <Trash2 className="size-4" />
                                    Delete item
                                </Button>
                            ) : null}
                        </div>
                        <div className="flex justify-end gap-2">
                            <Button type="button" variant="outline" onClick={closeEditModal}>
                                Cancel
                            </Button>
                            <Button type="button" onClick={saveItem} disabled={!itemDirty || savingItem || !draft?.name?.trim() || !hasValidDestination}>
                                <Save className="size-4" />
                                {savingItem ? "Saving item..." : itemModalMode === "create" ? "Create item" : "Save item"}
                            </Button>
                        </div>
                    </div>
                )}
            >
                {!draft ? (
                    <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
                        Select a module to edit it.
                    </div>
                ) : (
                    <div className="grid gap-4 py-1">
                        <Input
                            label="Title"
                            value={draft.name}
                            onChange={(event) => updateDraft("name", event.target.value)}
                            placeholder="Module title"
                            required
                        />

                        <div className="grid gap-2">
                            <p className="text-sm font-medium text-foreground">Icon</p>
                            <div className="flex items-center gap-2 rounded-md border bg-muted/10 p-2">
                                <div className="flex size-9 shrink-0 items-center justify-center rounded-md border bg-background text-foreground">
                                    {draft.icon ? (
                                        <DynamicIcon name={draft.icon} size={18} />
                                    ) : (
                                        <span className="text-xs text-muted-foreground">Icon</span>
                                    )}
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className={draft.icon ? "truncate text-sm font-medium text-foreground" : "truncate text-sm text-muted-foreground"}>
                                        {draft.icon || "No icon selected"}
                                    </p>
                                </div>
                                {draft.icon ? (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        className="h-8 px-2 text-xs"
                                        onClick={() => updateDraft("icon", "")}
                                    >
                                        Clear
                                    </Button>
                                ) : null}
                                <Button
                                    type="button"
                                    variant="outline"
                                    className="h-8 px-3 text-xs"
                                    onClick={() => setIconPickerOpen(true)}
                                >
                                    Select
                                </Button>
                            </div>
                        </div>

                        {canEditLinkedPage ? (
                            <div className="grid gap-2">
                                <p className="text-sm font-medium text-foreground">
                                    Destination {destinationRequired ? <span className="text-destructive">*</span> : null}
                                </p>
                                <InputSelect
                                    value={selectedPageValue}
                                    onChange={updateDraftPage}
                                    disabled={loadingPages}
                                    placeholder={loadingPages ? "Loading pages..." : "Select page"}
                                    options={[
                                        ...(!allowNoPage
                                            ? [{ value: DESTINATION_REQUIRED_VALUE, label: "Select destination", disabled: true }]
                                            : []),
                                        ...(allowNoPage
                                            ? [{ value: NO_PAGE_VALUE, label: "No page (container menu)" }]
                                            : []),
                                        ...pageOptions.map((page) => ({ value: page.slug, label: page.name })),
                                        { value: CUSTOM_LINK_VALUE, label: "Custom Link" },
                                    ]}
                                />
                                <p className="text-xs text-muted-foreground">
                                    {allowNoPage
                                        ? "Container menus may have no destination when they contain submenus."
                                        : "Choose a website page or provide a custom link."}
                                </p>
                                {isCustomLinkSelected ? (
                                    <Input
                                        label="Custom Link"
                                        value={customLinkValue}
                                        onChange={(event) => updateDraftCustomLink(event.target.value)}
                                        placeholder="/contact or https://example.com"
                                        required={destinationRequired}
                                    />
                                ) : null}
                            </div>
                        ) : null}

                        {canEditGroup ? (
                            <div className="grid gap-2">
                                <p className="text-sm font-medium text-foreground">Sidebar Group</p>
                                <InputSelect
                                    value={normalizeGroupName(draft.sidebar_group) || NO_GROUP_VALUE}
                                    onChange={(value) => updateDraft("sidebar_group", value === NO_GROUP_VALUE ? "" : value)}
                                    placeholder="Select group"
                                    options={[
                                        { value: NO_GROUP_VALUE, label: "No group" },
                                        ...editableGroupOptions.map((groupName) => ({
                                            value: groupName,
                                            label: groupName,
                                        })),
                                    ]}
                                />
                            </div>
                        ) : (
                            <div className="rounded-lg border bg-muted/10 p-3 text-sm">
                                <p className="text-xs uppercase tracking-wide text-muted-foreground">Sidebar Group</p>
                                <p className="mt-1 font-medium text-foreground">{draft.sidebar_group || "No group"}</p>
                            </div>
                        )}

                        <div className="grid gap-3 rounded-xl border bg-muted/10 p-4">
                            <label className="flex items-center gap-2 text-sm font-medium text-foreground">
                                <Checkbox
                                    checked={draft.show_in_sidebar}
                                    onCheckedChange={(checked) => updateDraft("show_in_sidebar", Boolean(checked))}
                                />
                                Show in sidebar
                            </label>

                            <label className="flex items-center gap-2 text-sm font-medium text-foreground">
                                <Checkbox
                                    checked={draft.is_active}
                                    onCheckedChange={(checked) => updateDraft("is_active", Boolean(checked))}
                                />
                                Active
                            </label>
                        </div>
                    </div>
                )}
            </AppModal>

            <AppModal
                openModal={deleteItemModalOpen}
                onClose={(open) => {
                    if (!open) {
                        setDeleteItemModalOpen(false);
                    }
                }}
                title="Delete Menu Item"
                subTitle="Only custom sidebar menu items can be deleted."
                maxWidth="w-[min(460px,calc(100vw-2rem))]"
                footer={(
                    <div className="flex w-full justify-end gap-2">
                        <Button type="button" variant="outline" onClick={() => setDeleteItemModalOpen(false)}>
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            onClick={deleteItem}
                            disabled={deletingItem}
                        >
                            <Trash2 className="size-4" />
                            {deletingItem ? "Deleting..." : "Delete item"}
                        </Button>
                    </div>
                )}
            >
                <div className="grid gap-4 py-1">
                    <div className="rounded-lg border bg-muted/10 p-3 text-sm">
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">Menu item</p>
                        <p className="mt-1 font-medium text-foreground">{draft?.name}</p>
                    </div>
                    <p className="text-sm text-muted-foreground">
                        This removes the custom menu item from the sidebar manager. This action cannot be undone.
                    </p>
                </div>
            </AppModal>

            <IconManager
                isOpen={iconPickerOpen}
                selectedIconName={draft?.icon || "Heart"}
                onClose={() => setIconPickerOpen(false)}
                onSelect={(iconName) => {
                    updateDraft("icon", iconName);
                    setIconPickerOpen(false);
                }}
            />
        </div>
    );
}

function SidebarGroupTitleRow({ title, number, collapsed, canAcceptDrop, onEdit, onToggleCollapse }) {
    const { isOver, setNodeRef } = useDroppable({
        id: groupDropId(title),
        data: {
            type: "group",
            groupName: title,
        },
    });

    return (
        <div
            ref={setNodeRef}
            className={`mt-5 flex items-center gap-2 rounded-md border px-3 py-2.5 text-xs font-semibold uppercase tracking-wider text-primary shadow-sm first:mt-0 ${isOver && canAcceptDrop ? "border-primary bg-primary/15 ring-2 ring-primary/30" : "border-primary/15 bg-primary/5"}`}
        >
            <button
                type="button"
                className="rounded-md border border-primary/20 bg-background p-1.5 text-primary hover:bg-primary/10"
                title={collapsed ? "Expand group" : "Collapse group"}
                onClick={(event) => {
                    event.stopPropagation();
                    onToggleCollapse(title);
                }}
            >
                <ChevronRight className={`size-3.5 transition-transform ${collapsed ? "rotate-0" : "rotate-90"}`} />
            </button>
            <Layers3 className="size-4 opacity-80" />
            <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] leading-none text-primary">
                Group {number}
            </span>
            <span className="min-w-0 flex-1 truncate">{title}</span>
            {isOver && canAcceptDrop ? (
                <span className="shrink-0 rounded-md bg-primary px-2 py-1 text-[10px] font-semibold normal-case tracking-normal text-primary-foreground shadow-sm">
                    Drop in this group
                </span>
            ) : null}
            <button
                type="button"
                className="rounded-md border border-primary/20 bg-background p-1.5 text-primary hover:bg-primary/10"
                title="Edit group"
                onClick={(event) => {
                    event.stopPropagation();
                    onEdit(title);
                }}
            >
                <SquarePen className="size-3.5" />
            </button>
        </div>
    );
}

function SidebarModuleRow({ module, selected, canAcceptDrop, dropPlacement, hasChildren, isCollapsed, onSelect, onEdit, onToggleCollapse }) {
    const { attributes, listeners, setNodeRef, isDragging, isOver } = useSortable({
        id: module.id,
        data: {
            type: "module",
            moduleId: module.id,
        },
    });
    const markerClassName = module.depth === 0
        ? null
        : module.depth === 1
            ? "border-blue-400"
            : "border-amber-600";

    const showDropSpace = isOver && !isDragging && canAcceptDrop && ["before", "after"].includes(dropPlacement);

    return (
        <div style={{ marginLeft: module.depth * INDENT }}>
            {showDropSpace && dropPlacement === "before" ? <SidebarDropSpace label="Drop before" /> : null}
            <div
                ref={setNodeRef}
                className={`group flex items-center gap-1 rounded-md border bg-background p-1 shadow-sm transition-colors ${selected ? "border-primary/50 bg-primary/5" : "border-border hover:border-primary/30"} ${isDragging ? "opacity-25" : ""}`}
                onClick={() => onSelect(module.id)}
            >
            { markerClassName && (
            <span className={`h-8 w-0 rounded border ${markerClassName}`} />
            )}
            <button
                type="button"
                className="cursor-move mr-2 rounded border bg-muted/30 p-2 text-muted-foreground hover:text-foreground"
                title={module.depth === 0 ? "Reorder or move to another group" : "Reorder within this parent menu"}
                {...attributes}
                {...listeners}
            >
                <GripVertical className="size-4" />
            </button>

            <div className="flex items-center justify-center bg-muted/10 text-muted-foreground">
                {module.icon ? (
                    <DynamicIcon name={module.icon} size={17} />
                ) : (
                    <Layers3 className="size-4 opacity-50" />
                )}
            </div>

            <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                    <p className="min-w-0 truncate text-sm text-foreground">{module.name}</p>
                    {hasChildren ? (
                        <button
                            type="button"
                            className="flex size-7 shrink-0 items-center justify-center rounded-md border bg-muted/20 text-muted-foreground shadow-sm hover:border-primary/30 hover:bg-muted hover:text-foreground"
                            title={isCollapsed ? "Expand submenu" : "Collapse submenu"}
                            onClick={(event) => {
                                event.stopPropagation();
                                onToggleCollapse(module.id);
                            }}
                        >
                            {isCollapsed ? <ChevronRight className="size-4" /> : <ChevronDown className="size-4" />}
                        </button>
                    ) : null}
                </div>
            </div>

                <div className="flex items-center gap-2 text-muted-foreground">
                <button
                    type="button"
                    className="rounded-md border bg-background p-1.5 opacity-100 hover:text-foreground sm:opacity-0 sm:group-hover:opacity-100"
                    title="Edit sidebar item"
                    onClick={(event) => {
                        event.stopPropagation();
                        onEdit(module.id);
                    }}
                >
                    <SquarePen className="size-4" />
                </button>

                </div>
            </div>
            {showDropSpace && dropPlacement === "after" ? <SidebarDropSpace label="Drop after" /> : null}
        </div>
    );
}

function SidebarDropSpace({ label }) {
    return (
        <div className="my-2 flex h-9 items-center gap-2 rounded-md border-2 border-dashed border-primary/60 bg-primary/10 px-3 text-xs font-semibold text-primary">
            <span className="h-0.5 flex-1 rounded-full bg-primary/60" />
            {label}
            <span className="h-0.5 flex-1 rounded-full bg-primary/60" />
        </div>
    );
}

function SidebarDragPreview({ module }) {
    return (
        <div className="flex w-[min(36rem,calc(100vw-2rem))] items-center gap-2 rounded-md border border-primary/40 bg-background px-3 py-2 shadow-xl">
            <GripVertical className="size-4 shrink-0 text-muted-foreground" />
            {module.icon ? (
                <DynamicIcon name={module.icon} size={17} />
            ) : (
                <Layers3 className="size-4 shrink-0 text-muted-foreground" />
            )}
            <span className="min-w-0 truncate text-sm font-medium text-foreground">{module.name}</span>
        </div>
    );
}
