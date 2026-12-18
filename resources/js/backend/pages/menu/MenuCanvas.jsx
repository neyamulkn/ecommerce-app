import { DndContext, PointerSensor, KeyboardSensor, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy, } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ChevronRight, Info, LayoutList, SquarePen, Trash2 } from "lucide-react"
import { memo, useCallback, useEffect, useMemo, useState } from "react";

import api from "@backend/api/axios";
import { Button } from "@backend/components/ui/button";
import { toastNotify } from "@backend/utils/toast";

const INDENT = 36;
export default function MenuCanvas({menu_id, activeMenu, loadingMenuItem=false, menuItems, setMenuItems, setSelectedItem, deleteMenuItem, createMenuModal, isDirty, setIsDirty, deleteMenu, canEdit=false }){

    const MAX_DEPTH = 2;
    const [menuUpdate, setUpdateMenu] = useState(false);
    const [lastSavedSnapshot, setLastSavedSnapshot] = useState(null);

    const sensors = useSensors( useSensor(PointerSensor), useSensor(KeyboardSensor));

    const handleDragEnd = useCallback((event) => {
        const { active, over, delta } = event;
        if (!over) return;

        const overItem = menuItems.find(i => i.id === over.id);

        if (overItem.depth >= MAX_DEPTH && delta.x >= INDENT) {
            toastNotify.error('Maximum depth reached'); return;
        }
        setIsDirty(true);
        setMenuItems(prev => {
            const oldIndex = prev.findIndex(i => i.id === active.id);
            const newIndex = prev.findIndex(i => i.id === over.id);
            if (oldIndex === -1 || newIndex === -1) return prev;

            const dragged = prev[oldIndex];
            let newDepth = dragged.depth + Math.round(delta.x / INDENT);
            newDepth = Math.max(0, Math.min(newDepth, MAX_DEPTH));

            // Limit depth to +1 of above item
            if (newIndex > 0) {
                newDepth = Math.min(newDepth, prev[newIndex - 1].depth + 1);
            }else{
                newDepth = 0;
            }

            // Detect branch
            let end = oldIndex + 1;
            while (prev[end]?.depth > dragged.depth) end++;

            const branch = prev.slice(oldIndex, end);
            const branchIds = new Set(branch.map(i => i.id));

            if (over.id !== active.id && branchIds.has(over.id)) {
                return prev;
            }

            const rest = prev.filter(i => !branch.includes(i));

            const depthOffset = newDepth - dragged.depth;

            const updatedBranch = branch.map(i => ({
                ...i,
                depth: Math.max(0, ((i.depth + depthOffset) > MAX_DEPTH ? MAX_DEPTH : (i.depth + depthOffset)))
            }));

            rest.splice(newIndex, 0, ...updatedBranch);

            return rebuildHierarchy(rest);
        });

    }, [menuItems, setIsDirty, setMenuItems]);

    const rebuildHierarchy = (flatItems) => {
        const stack = []; // To track potential parents at each depth level

        return flatItems.map((item) => {
            //Remove any menuItems from stack that are deeper or equal to current item
            while (stack.length > 0 && stack[stack.length - 1].depth >= item.depth) {
            stack.pop();
            }

            //The item at the top of the stack is the parent
            const parent_id = stack.length > 0 ? stack[stack.length - 1].id : null;

            //Push current item to stack (it might be a parent for the next item)
            stack.push(item);

            return { ...item, parent_id };
        });
    };

    const [collapsedIds, setCollapsedIds] = useState([]);
    const toggleCollapse = (id) => {
        setCollapsedIds((current) =>
            current.includes(id)
            ? current.filter((i) => i !== id) // "Expand": Remove from list
            : [...current, id]                // "Collapse": Add to list
        );
    };

    const visibleItems = useMemo(() => {
        const hidden = new Set();
        const collapsedSet = new Set(collapsedIds);

        menuItems.forEach((item, index) => {
            if (collapsedSet.has(item.id)) {
                for (let i = index + 1; i < menuItems.length; i++) {
                    if (menuItems[i].depth <= item.depth) break;
                    hidden.add(menuItems[i].id);
                }
            }
        });

        return menuItems.filter(i => !hidden.has(i.id));
    }, [menuItems, collapsedIds]);

    const visibleIds = useMemo(() => visibleItems.map(i => i.id), [visibleItems]);

    // Check menu item has children
    const hasChildrenMap = useMemo(() => {
        const map = {};
        menuItems.forEach((item, index) => {
            map[item.id] = menuItems[index + 1]?.depth > item.depth;
        });
        return map;
    }, [menuItems]);

    const currentSnapshot = useMemo(() => JSON.stringify({
            menuItems: menuItems.map(item => ({
                id: item.id,
                title: item.title,
                depth: item.depth,
                parent_id: item.parent_id,
                url: item.url,
                image_url: item.image_url,
                mega: item.mega,
                mega_column: item.mega_column,
            })),
        }), [menuItems]);

    useEffect(() => {
        setLastSavedSnapshot(null);
    }, [menu_id]);

    //When menu items load
    useEffect(() => {
        if (!loadingMenuItem && activeMenu?.id && lastSavedSnapshot === null) {
            setLastSavedSnapshot(currentSnapshot);
            setIsDirty(false);
        }
    }, [activeMenu?.id, currentSnapshot, lastSavedSnapshot, loadingMenuItem, setIsDirty]);

    // Auto-detect dirty state
    useEffect(() => {
        if (!lastSavedSnapshot) return;

        setIsDirty(currentSnapshot !== lastSavedSnapshot);
    }, [currentSnapshot, lastSavedSnapshot, setIsDirty]);


    const updateMenuItems = async () => {
        setUpdateMenu(true);
        try{
            const res = await api.put(`/menu-allitems/update/${menu_id}`, {
                menuItems,
            });
            // Mark clean is dirty
            setLastSavedSnapshot(currentSnapshot);
            setIsDirty(false);
            toastNotify.success(res.data.message || "Menu saved successfully");

        }catch(error){
            toastNotify.error('Menu update failed.');
            console.error(error);
        }
        setUpdateMenu(false);
    };

    return (
        <>
            {!activeMenu?.id && !menu_id ? (
                <div className="flex flex-col items-center mt-6">
                <Info size={70} color="#fff" style={{ background:'#f1776e', padding: '5px', borderRadius: '50px', stroke: '#fff' }} />
                <h1 className="font-semibold mt-5 px-2 text-center"> Please select a menu or create to start editing.</h1>
                <p className="text-center text-gray-600 p-3">Start building your website navigation by adding <br/> categories, pages, or custom links to your menu.</p>
                {createMenuModal && <Button onClick={createMenuModal} className="bg-blue-600 text-white cursor-pointer">+ Create a new menu</Button>}
                </div>
            ) : loadingMenuItem && loadingMenuItem != 'error' ? (
                <div className="space-y-2 animate-pulse">
                {[...Array(6)].map((_, i) => (
                    <div key={i} className="h-10 w-full bg-gray-100 rounded border mb-1 p-1 flex gap-2 items-center"><div className="w-9.3 border-r p-0 px-2.5 text-gray-400">⠿</div>  </div>
                ))}
                </div>
            ) : menuItems.length > 0 ? (
                <div>
                <div>
                <DndContext sensors={sensors} onDragEnd={handleDragEnd}  >
                    <SortableContext items={visibleIds} strategy={verticalListSortingStrategy} >
                    {visibleItems.map(item => {
                        return (
                            <SortableItem
                            key={item.id}
                            item={item}
                            hasChildren={hasChildrenMap[item.id]}
                            menuItems={menuItems}
                            toggleCollapse={toggleCollapse}
                            isCollapsed={collapsedIds.includes(item.id)}
                            onEdit={setSelectedItem}
                            deleteMenuItem={deleteMenuItem}
                            />
                        )
                    })}
                    </SortableContext>
                </DndContext>
                </div>
                <footer className="mt-3 pt-3 flex border-t justify-end flex-wrap gap-[18px]">
                {deleteMenu && <Button onClick={() => deleteMenu(activeMenu.id)} type="button" className="bg-red-600 text-white cursor-pointer"><span >Delete Menu</span></Button>}
                {canEdit && <Button type="button" disabled={!isDirty || menuUpdate} onClick={() => updateMenuItems()} className={`${isDirty ? 'bg-green-600 hover:bg-green-700 cursor-pointer' : 'bg-gray-400 cursor-not-allowed'}`}><span >
                    {menuUpdate ? <span className="flex items-center gap-1"> Updating...</span> : 'Save Changes'}</span>
                </Button>}
                </footer>
                </div>
            ) : (
                <div className="flex flex-col items-center mt-6">
                <LayoutList size={80} color="#fb6565" strokeWidth="1.5px" />
                <h1 className="font-semibold mt-5 px-2 text-center">No items found for this menu.</h1>
                <p className="text-center text-gray-600 mt-1 px-2">Use the left sidebar to add items and start building your menu.</p>
                <div className="mt-4 flex gap-3">
                    {deleteMenu && <Button onClick={() => deleteMenu(activeMenu.id)} type="button" className="bg-red-600 text-white cursor-pointer"><span >Delete Menu</span></Button>}
                    {canEdit && <Button type="button" disabled={!isDirty || menuUpdate} onClick={() => updateMenuItems()} className={`${isDirty ? 'bg-green-600 hover:bg-green-700 cursor-pointer' : 'bg-gray-400 cursor-not-allowed'}`}><span >
                        {menuUpdate ? <span className="flex items-center gap-1"> Updating...</span> : 'Save Changes'}</span>
                    </Button>}
                </div>
                </div>
            )}
        </>
    );
}

/* ================= SORTABLE ITEM ================= */
const SortableItem = memo(function SortableItem({ item, hasChildren, isCollapsed, onEdit, deleteMenuItem, toggleCollapse }) {
    const { setNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({ id: item.id });

    return (
        <div ref={setNodeRef}
            style={{ transform: CSS.Transform.toString(transform), transition, marginLeft: item.depth * INDENT, background: isDragging ? '#f0fdf4' : '#fff', marginBottom: '5px' }}
            className={`group flex items-center p-1 bg-white border rounded hover:border-[#dcfce7]`} >
            <span {...listeners} {...attributes}  className="cursor-move mr-2 text-gray-400 border-r py-1 px-2.5" title="Drag to reorder"> ⠿ </span>
            <span className="flex-1">
                <div className="flex items-center gap-1">
                {item.image_url && (
                    <img src={item.image_url} className="w-8 h-8 rounded object-cover border" alt="" />
                )}
                <span >{item.title}</span>
                </div>
            </span>

            <span className="opacity-0 group-hover:opacity-100 ">
                {onEdit && <button title="Edit" onClick={() => onEdit(item)} className="text-xs cursor-pointer text-blue-600 p-1 items-center bg-gray-50"><SquarePen size={14} /></button>}
                {deleteMenuItem && <button title="Remove item" className="text-red-500 text-sm cursor-pointer items-center p-1 bg-gray-50" onClick={() =>  deleteMenuItem(item.id) } >  <Trash2 size={14}  /> </button>}
            </span>
            <span className="w-7">
                {hasChildren && (
                <button
                    onClick={(e) => { e.stopPropagation(); toggleCollapse(item.id); }}
                    className="transform transition-transform pl-1 cursor-pointer duration-200 text-gray-500 hover:text-black"
                    style={{ rotate: isCollapsed ? '0deg' : '90deg' }}
                >
                    <ChevronRight size={20}/>
                </button>
                )}
            </span>
        </div>
    );
});
