import { Redo, SquarePen, Undo } from "lucide-react"
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import api from "@backend/api/axios";
import { Button } from "@backend/components/ui/button";
import useCan from "@backend/hooks/useCan";
import { useConfirmAlertModalHook, ConfirmAlertModal } from "@backend/modal/ConfirmAlertModal";
import { DynamicFormModal } from "@backend/modal/DynamicFormModal";
import { toastNotify } from "@backend/utils/toast";


import useUndoRedo from "./helpers/useUndoRedo";
import MenuCanvas from "./MenuCanvas";
import MenuItemsPanel from "./MenuItemsPanel";
import MenuSettingPanel from "./MenuSettingPanel";
import { ROUTES } from "../../lib/routes";

/* ================= MAIN ================= */
export default function MenuBuilder() {
    const can = useCan();
    const canCreateMenu = can("menu-create");
    const canEditMenu = can("menu-edit");
    const canDeleteMenu = can("menu-delete");
    const { menu_id } = useParams();
    const navigate = useNavigate();

    const [menus, setMenus] = useState([]);
    const [menuItemTypes, setMenuItemTypes] = useState([]);
    const [menuLocations, setMenuLocations] = useState([]);
    const [loadingMenuItem, setLoadingMenuItem] = useState(false);
    const [selectedItem, setSelectedItem] = useState(null);

    const [isDirty, setIsDirty] = useState(false);

    const { state: menuItems, set: setMenuItems, initialize, undo, redo, canUndo, canRedo } = useUndoRedo([]);

    //delete alert modal hook
    const { configAlertModal, alertModalContent, handleAlertConfirm, handleAlertClose } = useConfirmAlertModalHook();

    //insert modal form
    const [modalFormContent, setModalFormContent] = useState({modalOpen: false});

    //load menus
    useEffect(() => {
        const getMenus = async () => {
            const res = await api.get('/menus');
            setMenus(res.data.menus);
            if(res.data.menuItemTypes){
                setMenuItemTypes(res.data.menuItemTypes);
            }
            setMenuLocations(res.data.menuLocations || []);
        }
        getMenus();
    }, []);

    useEffect(() => {
        if (menus.length > 0 && !menu_id) {
            navigate(ROUTES.menu.edit(menus[0].id), { replace: true });
        }
    }, [menu_id, menus, navigate]);

    //Fetch items whenever the menu_id in the URL changes
    useEffect(() => {
        setSelectedItem(null);
        setLoadingMenuItem(true);
        if (menu_id) {
            api.get(`/menu-items/${menu_id}`).then(res => {setLoadingMenuItem(false); setMenuItems(res.data);  initialize(res.data);});
        } else {
            setMenuItems([]);
            setLoadingMenuItem(false);
        }
    }, [initialize, menu_id, setMenuItems]);

    //find the current active menu based on the URL
    const activeMenu =  useMemo(() => {
        return menus.find(m => m.id == menu_id) || null;
    }, [menus, menu_id]);

    const handleMenuSaved = useCallback((savedMenu) => {
        setMenus((current) => {
            let found = false;
            const updated = current.map((menu) => {
                if (menu.id === savedMenu.id) {
                    found = true;
                    return { ...menu, ...savedMenu };
                }
                if (savedMenu.location && menu.location === savedMenu.location) {
                    return { ...menu, location: null };
                }
                return menu;
            });

            return found ? updated : [...updated, savedMenu];
        });
    }, []);

    //redo/undo update selected item
    useEffect(() => {
        setSelectedItem((current) => (
            current ? menuItems.find((item) => item.id === current.id) ?? null : null
        ));
    }, [menuItems]);

    //alert before browser refresh / tab close
    useEffect(() => {
        const handler = (e) => {
            if (!isDirty) return;
            e.preventDefault();
            e.returnValue = ""; // Required for browser dialog
        };

        window.addEventListener("beforeunload", handler);
        return () => window.removeEventListener("beforeunload", handler);
    }, [isDirty]);

    const handleMenuChange = async (e) => {
        const id = e.target.value;
        //alert change before MENU SWITCH
        if (isDirty && menuItems.length > 0) {
            const confirm = await configAlertModal({
                title: "Unsaved Changes",
                message: "You have unsaved changes. Do you want to discard them?",
                confirmText: "Discard Changes",
                type: "warning"
            });

            if (!confirm) return;
        }

        navigate(id ? `${ROUTES.menu.edit(id)}` : `${ROUTES.menu.list}`);
        handleAlertClose();
    };

    const createMenuModal = () => {
        setModalFormContent({
            mode: "create",
            title: "Create A New Menu",
            fields: [
                { name: "title", label: "Menu Name", type: "text", placeholder:'Enter menu name', required: true },
                { name: "location", label: "Display Location", type: "select", options: menuLocations, default: "" },
            ],
        });
    };

    const editMenuModal = (menu) => {
        setModalFormContent({
            mode: "edit",
            title: "Edit Menu",
            fields: [
                { name: "title", label: "Menu Name", type: "text", placeholder:'Enter menu name', required: true },
                { name: "location", label: "Display Location", type: "select", options: menuLocations },
            ],
            initialData: {
                id: menu.id,
                title: menu.title,
                location: menu.location ?? "",
            },
        });
    };

    const submitModalForm = async (formInputData) => {
        if (modalFormContent.mode === "create") {
            const response = await api.post('/create/menu', formInputData.inputValues, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });

            if(response.data.status){

                handleMenuSaved(response.data.data);

                // auto-select the create menu
                navigate(`/admin/menu/${response.data.data.id}`, { replace: true });

                setModalFormContent((p) => ({ ...p, modalOpen: false}));
                toastNotify.success(response.data.message);
                //pass callback response
                //return response.data;
            }
        }

        if (modalFormContent.mode === "edit") {
            const editMenuId = modalFormContent.initialData?.id ?? menu_id;

            if (!editMenuId) {
                setModalFormContent((p) => ({ ...p, loading: false }));
                return;
            }

            const response = await api.put(`/menu/edit/${editMenuId}`, formInputData.inputValues);
            if(response.data.status){
                toastNotify.success(response.data.message);

                const updatedMenu = response.data.data ?? response.data;
                handleMenuSaved(updatedMenu);
            }
        }

        setModalFormContent(p => ({ ...p, loading: false }));
    };

    const deleteMenu = async (id) => {
        //set modal value via configAlertModal under useConfirmAlertHook
        const setModalValueResponse = await configAlertModal({
            title: "Delete Menu",
            message: "Are you sure you want to delete this menu?",
            confirmText:'Yes Delete',
            actionUrl:`menu/delete/${id}`
        });

        //check if is confirm execute next
        if (setModalValueResponse) {
            //remove menu
            setMenus((prev) => prev.filter((item) => item.id !== id));
            navigate('/admin/menu');
        };

        handleAlertClose();
    };

    const deleteMenuItem = async (id) => {
        //set modal value via configAlertModal under useConfirmAlertHook
        const setModalValue = await configAlertModal({
            title: "Delete Menu Item",
            message: "Are you sure you want to delete this item?",
            type: 'danger',
            confirmText:'Yes Delete'
        });

        if (!setModalValue) return;
        try{
            setMenuItems(prev => {
                const index = prev.findIndex(i => i.id === id);
                if (index === -1) return prev;

                const currentDepth = prev[index].depth;
                const itemsToKeep = [];
                let skip = true;

                for (let i = 0; i < prev.length; i++) {
                    if (i === index) {
                        skip = true;
                        continue;
                    }

                    if (skip && prev[i].depth <= currentDepth) {
                        skip = false;
                    }

                    if (!skip) itemsToKeep.push(prev[i]);
                }

                return itemsToKeep;
            });

            const res = await api.post(`menu-item/delete/${id}`);
            if(res.data.status){
                toastNotify.success(res.data.message);
                if (selectedItem?.id === id) setSelectedItem(null);
            }else{
                toastNotify.error(res.data.message);
            }
        }catch{
            toastNotify.error('Item delete failed');
        }

        handleAlertClose();
    };

    return (
        <>
            <div className="flex flex-col sm:flex-row justify-between pb-2">
                <div>
                <h2 className="text-lg font-medium">Menu Management</h2>

                </div>
                {canCreateMenu && <Button onClick={createMenuModal} className="bg-blue-600 text-white cursor-pointer">+ Create a new menu</Button>}
            </div>

            <div className="wrapper grid grid-cols-12 w-full top-0" >
                {/* LEFT */}
                <div className={`col-span-12 border-r top-0 sticky overflow-y-auto h-screen scrollbar-hide ${canEditMenu ? "sm:col-span-3" : "hidden"}`}>
                    {canEditMenu && <MenuItemsPanel menuItemTypes={menuItemTypes} activeMenu={activeMenu} setMenuItems={setMenuItems} totalMenuItems={menuItems.length} setLoadingMenuItem={setLoadingMenuItem} />}
                </div>

                {/* MIDDLE */}
                <div className={`col-span-12 border-r p-3 ${canEditMenu ? "sm:col-span-6" : "sm:col-span-12"}`}>
                    <div className="flex justify-between  pb-2 mb-2">
                        <div className="flex items-center gap-2">

                            {menuItems.length > 0 && (
                            <>
                            <h5 className="pb-1 font-medium">Menu Items: </h5>
                            <div className="flex items-center gap-2">
                            <button onClick={undo}
                                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                                title="Undo" disabled={!canUndo}
                            >
                                <Undo style={{ color: canUndo ? '#000' : '#ccc' }} className="w-5 h-5 text-gray-600" />
                            </button>
                            <button onClick={redo}
                                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                                title="Redo"  disabled={!canRedo}
                            >
                                <Redo style={{ color: canRedo ? '#000' : '#ccc' }} className="w-5 h-5 text-gray-600" />
                            </button>
                            </div>
                            </>
                        )}
                        </div>
                        <div className="flex items-center gap-2">
                        <span  className="font-medium">Select a Menu: </span>
                        <select value={menu_id || ''} onChange={handleMenuChange} name="menu" className={`w-50 border rounded p-2 ${loadingMenuItem == 'error' ? 'bg-red-50 border-red-400' : ''}`}>
                            <option value="">Select One</option>
                            {menus && menus.map(menu => (
                                <option key={menu.id} value={menu.id}>
                                {menu.title}
                                </option>
                            ))}
                        </select>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={!canEditMenu || !activeMenu}
                            onClick={() => editMenuModal(activeMenu)}
                            className="cursor-pointer"
                            aria-label="Edit menu"
                            title="Edit menu"
                        >
                            <SquarePen className="h-4 w-4" />
                        </Button>
                        </div>
                    </div>

                    <MenuCanvas menu_id={menu_id} activeMenu={activeMenu} loadingMenuItem={loadingMenuItem} menuItems={menuItems} setMenuItems={setMenuItems} setSelectedItem={canEditMenu ? setSelectedItem : undefined} deleteMenuItem={canEditMenu ? deleteMenuItem : undefined} isDirty={isDirty} setIsDirty={setIsDirty} createMenuModal={canCreateMenu ? createMenuModal : undefined} deleteMenu={canDeleteMenu ? deleteMenu : undefined} canEdit={canEditMenu} />
                </div>

                {/* RIGHT */}
                <div className={`col-span-12 p-3 top-0 sticky h-screen overflow-y-auto ${canEditMenu ? "sm:col-span-3" : "hidden"}`}>
                    {canEditMenu && <MenuSettingPanel selectedItem={selectedItem} setSelectedItem={setSelectedItem} setMenuItems={setMenuItems} deleteMenuItem={deleteMenuItem} />}
                </div>
            </div>

            <DynamicFormModal modalFormContent={modalFormContent} setModalFormContent={setModalFormContent} submitModalForm={submitModalForm} />
            <ConfirmAlertModal alertModalContent={alertModalContent} handleAlertConfirm={handleAlertConfirm} handleAlertClose={handleAlertClose} />
        </>
    );
}
