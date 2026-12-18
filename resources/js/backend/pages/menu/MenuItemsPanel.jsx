import { useEffect, useState } from "react";

import api from "../../api/axios";
import { Button } from "../../components/ui/button";
import { toastNotify } from "../../utils/toast";

export default function MenuItemsPanel({menuItemTypes=[], activeMenu, setMenuItems, totalMenuItems, setLoadingMenuItem }) {
    const [selectedItems, setSelectedItems] = useState([]);
    const [openSections, setOpenSections] = useState([]);
    const [customLink, setCustomLink] = useState({ title: "", url: "" });
    const [searchQuery, setSearchQuery] = useState({});
    const [visibleCount, setVisibleCount] = useState({});
    const LoadMore = 7;

    useEffect(() => {
        setOpenSections([menuItemTypes[0]?.title]); //open first item
    }, [menuItemTypes]);

    const toggleSection = (title) => { setOpenSections(prev => prev.includes(title) ? prev.filter(t => t !== title) : [...prev, title] ); };
    const isAllSelected = (items, type) => items.length > 0 && items.every(item => selectedItems.some(sel => sel.id === item.id && sel.type === type) );

    const toggleSelectAll = (items, type, checked) => {
        setSelectedItems(prev => {
            if (checked) {
                const newItems = items .filter(item => !prev.some(p => p.title === item.title)) .map(item => ({ id: item.id, title: item.title, slug: item.slug, type }));
                return [...prev, ...newItems];
            }
            return prev.filter(item => item.type !== type || !items.some(i => i.title === item.title) );
        });
    };

    const getSearchValue = (type) => searchQuery[type] || "";

    const handleSearch = (type, value) => {
        setSearchQuery(prev => ({ ...prev, [type]: value }));
        setVisibleCount(prev => ({ ...prev, [type]: LoadMore }));
    };

    const loadMore = (type) => {
        setVisibleCount(prev => ({
            ...prev,
            [type]: (prev[type] || LoadMore) + LoadMore
        }));
    };

    const renderSection = (title, menuItems = [], type) => {
        const isOpen = openSections.includes(title);
        if (menuItems.length === 0 && type !== "custom") return null;

        const query = getSearchValue(type);

        const filteredItems = type !== "custom" && menuItems.filter(item =>
            item.title.toLowerCase().includes(query.toLowerCase())
        );

        const visibleItems = type !== "custom" && filteredItems.slice(  0, visibleCount[type] || LoadMore );

        return (
            <div key={title} className="mb-2 border rounded">
                <span className="w-full flex px-3 gap-1 bg-gray-50 hover:bg-gray-100">
                    {type !== "custom" && (
                    <input title="Select All" className="cursor-pointer" type="checkbox" checked={isAllSelected(visibleItems, type)}
                    onChange={(e) => toggleSelectAll(visibleItems, type, e.target.checked) }
                    />)}
                    <button
                    onClick={() => toggleSection(title)}
                    className="w-full flex justify-between items-center py-3 font-semibold text-sm cursor-pointer"
                    > { title }
                    <span>{isOpen ? "−" : "+"}</span>
                    </button>
                </span>

                {isOpen && (
                <div className="p-3 bg-white space-y-2 border-t">
                    {/* SEARCH */}
                    {type !== "custom" && menuItems.length > 5 && (
                        <input
                        type="text"
                        placeholder={`Search ${type}`}
                        className="w-full border p-2 text-sm rounded"
                        value={query}
                        onChange={(e) => handleSearch(type, e.target.value)}
                        />
                    )}

                    {/* CUSTOM LINKS */}
                    {type === "custom" ? (
                        <div className="space-y-3">
                        {menuItems.map((field) => (
                            <input key={field.name}
                            name={field.name}
                            type={field.type}
                            placeholder={field.placeholder}
                            className="w-full border p-2 text-sm rounded"
                            value={customLink[field.name]}
                            onChange={e =>
                            setCustomLink({ ...customLink, [field.name]: e.target.value })
                            } />
                        ))}

                        <button
                            className="w-full bg-gray-800 text-white text-xs py-2 rounded"
                            onClick={() => {
                            if (!customLink.title) return;
                            addMenuItems([{ ...customLink, type: "custom", sort_order: totalMenuItems }]);
                            setCustomLink({ title: "", url: "" });
                            }}
                        >
                            Add Custom Link
                        </button>
                        </div>
                    ) : (
                        <>
                        {/* ITEMS */}
                        {visibleItems.length > 0 ? visibleItems.map(item => (
                            <label key={item.id} className="flex justify-between items-center group">
                            <div className="flex items-center gap-1 text-sm">
                                <input
                                type="checkbox"
                                checked={selectedItems.some(x => x.title === item.title)}
                                onChange={(e) => {
                                    const checked = e.target.checked;
                                    setSelectedItems(prev =>
                                    checked
                                        ? [...prev, { id: item.id, title: item.title, slug: item.slug, type }]
                                        : prev.filter(x => x.title !== item.title)
                                    );
                                }}
                                />
                                {item.title}
                            </div>

                            <button title="Click to add"
                                className="opacity-0 group-hover:opacity-100 px-2 border rounded text-blue-600 cursor-pointer"
                                onClick={() =>
                                addMenuItems([{ ...item, type, sort_order: totalMenuItems + 1 }])
                                }
                            >
                                +
                            </button>
                            </label>
                        )) : (<label className="text-gray-500 text-center">No {type} found!</label>)}

                        {/* LOAD MORE */}
                        {filteredItems.length > visibleItems.length && (
                            <div className="flex justify-center">
                            <button
                            onClick={() => loadMore(type)}
                            className="text-xs text-blue-600 hover:underline mt-1"
                            >
                            Load more
                            </button> </div>
                        )}
                    </>
                )}
                </div>
                )}
            </div>
        );
    };


    /* ---------- ADD Menu Items ---------- */
    const addMenuItems = async (newItems) => {

        if(!activeMenu?.id) {
            setLoadingMenuItem('error');
            toastNotify.error('Please at first select a menu.');
            return false;
        };

        console.log('Adding Menu Items:', newItems);

        try{
            const res = await api.post(`menu-item/add/${activeMenu.id}`, {'menuItems': newItems});

            if(res.status){
                setMenuItems(prev => [ ...prev, ...res.data.data.map(newItem => ({ ...newItem })) ]);
            }
        }catch(err){
            console.log(err);
        }
    };

    return (
        <div className="p-2 relative">
        <h3 className="mb-2 font-medium">Menu Item Type</h3>
        {(menuItemTypes.length > 0) ? (
            <div>
            {menuItemTypes && menuItemTypes.map((menu) =>
                renderSection(menu.title, menu?.items, menu.type)
            )}

            {selectedItems.length > 0 && (
                <Button className="w-full mt-4 bg-blue-600 text-white shadow hover:bg-blue-700 cursor-pointer"
                onClick={() => {
                    const newItems = selectedItems.map((item, i) => ({
                    id:item.id,
                    title: item.title,
                    type: item.type,
                    slug: item.slug,
                    sort_order:totalMenuItems+i
                    }));
                    addMenuItems(newItems);
                    setSelectedItems([]);
                }}
                >
                + Add Selected ({selectedItems.length})
                </Button>
            )}
            </div>
        ) : (
            <div className="space-y-2 animate-pulse">
                <div className="w-full h-50 rounded border mb-2">
                    <div className="w-[100%] border-b p-3 px-3 content-center bg-gray-50">Loading...</div>
                    <div className=" text-gray-200"></div>
                </div>

                <div className="w-full h-40 rounded border mb-2">
                    <div className="w-[100%] border-b p-3 px-3 content-center bg-gray-50">Loading...</div>
                    <div className=" text-gray-200"></div>
                </div>
                <div className="w-full h-40 rounded border mb-2">
                    <div className="w-[100%] border-b p-3 px-3 content-center bg-gray-50">Loading...</div>
                    <div className=" text-gray-200"></div>
                </div>
            </div>
        )}
        </div>
    );
}
