import { FileSliders} from "lucide-react"
import {useEffect, useState } from "react";

import api from "@backend/api/axios";
import { toastNotify } from "@backend/utils/toast";
export default function MenuSettingPanel({ selectedItem, setSelectedItem, setMenuItems, deleteMenuItem }) {

    const [uploading, setUploading] = useState(false);
    const [originalItem, setOriginalItem] = useState(null);
    const [errors, setErrors] = useState({});

    useEffect(() => {
        if (selectedItem && (!originalItem || originalItem.id !== selectedItem.id)) {
            setOriginalItem({ ...selectedItem });
        }
    }, [selectedItem?.id]);

    const onUpdate = (key, value) => {
        setMenuItems(prev => prev.map(i => i.id === selectedItem.id ? { ...i, [key]: value } : i ) );
        setSelectedItem(prev => ({ ...prev, [key]: value }));
        setErrors({ ...errors, [key]: "" });
    };


    const handleImageUpload = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        setUploading('image');
        const formData = new FormData();
        formData.append('image', file);

        try {
            // Assuming you have a Laravel route for media uploads
            const res = await api.post('media/upload', formData, {
                headers: {
                'Content-Type': 'multipart/form-data',
                },
            });

            // Update the menu item with the new image URL
            onUpdate('image_url', res.data.url);
        } catch (error) {
            console.error("Upload failed", error);
        } finally {
            setUploading(false);
        }
    };

    /* ---------- UPDATE SETTINGS ---------- */
    const updateMenuItem = async (e) => {
        e.preventDefault();
        if(!validate(e.target)) return;
        setUploading(true);
        try {
            const res = await api.post(`/menu-item/update/${selectedItem.id}`, selectedItem);
            setOriginalItem(null);
            setUploading(false);
            toastNotify.success(res.data.message);
        } catch (e) {
            setUploading(false);
            toastNotify.error('Menu item update failed');
            console.error(e);
        }
    };

    const updateCancel = () => {
        if (originalItem){
            // Revert the main list back to the originalItem values
            setMenuItems(prev =>
                prev.map(i =>
                i.id === originalItem.id ? originalItem : i
                )
            );
        }

        setSelectedItem(null);
        setOriginalItem(null);
    };

    const validate = (form) => {
        const prettyName = (name) => name.replace(/[_-]/g, " ").replace(/\b\w/g, (l) => l.toUpperCase());

        const fields = form.querySelectorAll("input, textarea, select");

        const newErrors = {};
        fields.forEach((field) => {
            const name = field.name;
            const value = field.type === "checkbox" ? field.checked : field.type === "file" ? field.files : field.value?.trim();
            const isRequired = field.required;
            if (isRequired && (!value || value.trim() === "")) {
                newErrors[name] = [`${prettyName(name)} is required`];
            }

            if (field.minLength && value.length < field.minLength) {
            newErrors[name] = [`${prettyName(name)} must be at least ${field.minLength} characters`];
            }
        });


        if (Object.keys(newErrors).length > 0) {
            setErrors(newErrors);
            return;
        }
        setErrors({});
        return true;
    }

    return (
        <div className=" space-y-3">
            <h4 className="font-semibold">Menu Item Setting</h4>
            {!selectedItem ? (
            <div className="flex flex-col items-center mt-8">
            <FileSliders size={70} color="#9E9E9E" strokeWidth="1.2px"/>
            <h1 className="font-semibold mt-5 px-2"> No item select for setting</h1>
            <p className="text-gray-600 p-2"> Select a menu item to edit its settings.</p>
            </div>
            ) : (
            <form onSubmit={updateMenuItem} noValidate className="flex flex-col gap-2">
                <label className="block text-sm ">Item Title<span className="text-red-500">*</span></label>
                <input className={`w-full border p-2 rounded ${errors['title'] ? 'border-red-500 bg-red-50' : 'border-gray-200'}`} placeholder="Enter item title"
                    name="title" required
                    value={selectedItem.title}
                    onChange={(e) => onUpdate("title", e.target.value)}
                />
                {errors["title"] && (
                    <p className="text-xs text-red-500">
                    {errors["title"]}
                    </p>
                )}
                {selectedItem.type === "custom" && (
                    <div>
                    <label className="block text-sm ">Item Url</label>
                    <input
                    name="url"
                    className="w-full border p-2 rounded"
                    placeholder="Enter URL"
                    value={selectedItem.url || ""}
                    onChange={(e) => onUpdate("url", e.target.value)}
                    />
                    </div>
                )}

                <div >
                    <label className="block text-sm">Item Image</label>
                    {selectedItem.image_url && (
                    <div className="mt-2 relative group w-20 h-20">
                        <img
                        src={selectedItem.image_url}
                        className="w-full h-full object-cover rounded border"
                        alt="Preview"
                        />
                        <button
                        onClick={() => onUpdate('image_url', null)}
                        className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full w-5 h-5 text-xs"
                        >
                        ×
                        </button>
                    </div>
                    )}

                    <input
                    type="file"
                    name="image_url"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="mt-2 w-full border p-2 rounded text-xs"
                    />
                    {uploading == 'image' && <p className="text-blue-500 text-xs mt-1">Uploading...</p>}
                </div>
                <label><input checked={selectedItem.target || false} onChange={(e) => onUpdate("target", e.target.checked)} type="checkbox" name="target" />  Open in a new tab </label>
                {selectedItem.depth === 0 && (
                <label className="flex items-center gap-2">
                    <input
                    type="checkbox" name="mega"
                    checked={selectedItem.mega || false}
                    onChange={(e) => onUpdate("mega", e.target.checked)}
                    />
                    Mega Menu
                </label>)}

                {selectedItem.mega && selectedItem.depth === 0 ? (
                    <div>
                        <label className="block text-sm">Mega Column</label>
                        <select
                        value={selectedItem.mega_column || ''} name="mega_column"
                        onChange={(e) => onUpdate("mega_column", Number(e.target.value))}
                        className="w-full border p-2 rounded mt-1" required
                        >
                        <option value="">Select Column</option>
                        <option value={1}>Column 1</option>
                        <option value={2}>Column 2</option>
                        <option value={3}>Column 3</option>
                        <option value={4}>Column 4</option>
                        </select>
                        {errors["mega_column"] && (
                            <p className="text-xs text-red-500">
                            {errors["mega_column"]}
                            </p>
                        )}
                    </div>
                ) : ''}

                <div className="mt-4 flex justify-between border-t pt-3 flex-wrap ">
                    <button type="button" title="Remove item" className="outline-1 px-2 p-1.5 outline-red-400 text-red-400 text-xs rounded cursor-pointer" onClick={() =>  deleteMenuItem(selectedItem.id) } >Delete Item</button>
                    <div className="flex justify-end gap-2">
                    <button type="button" onClick={updateCancel} className="outline-1 px-1.5 p-1.5 outline-gray-400 text-gray-400 text-xs rounded cursor-pointer"><span >Cancel</span></button>
                    <button type="submit" disabled={uploading} className="outline-1 px-1.5 p-1.5 outline-green-400 text-green-400 text-xs rounded cursor-pointer"><span >{uploading ? 'Item Updating...' : 'Update Item'}</span></button></div>
                </div>
            </form>
            )}
        </div>
    );
}
