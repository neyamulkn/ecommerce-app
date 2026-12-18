import { useEffect, useState } from "react";

import CategoryPicker from "@backend/components/category/CategoryPicker";

const idValue = (value) => (value === null || value === undefined ? "" : String(value));

export default function ProductCategorySelector({ value = {}, onChange, required = false, loadOptions }) {
    const [selectedCategory, setSelectedCategory] = useState(value?.primary || null);
    const [selectedCategoryId, setSelectedCategoryId] = useState(idValue(value?.primary?.id));
    const [search, setSearch] = useState("");
    const [options, setOptions] = useState([]);

    useEffect(() => {
        if (!loadOptions) return undefined;
        let active = true;
        const timer = setTimeout(() => {
            loadOptions(search).then((response) => {
                if (active) setOptions(response.data?.data || []);
            }).catch(() => { if (active) setOptions([]); });
        }, 250);
        return () => { active = false; clearTimeout(timer); };
    }, [loadOptions, search]);

    useEffect(() => {
        setSelectedCategory(value?.primary || null);
        setSelectedCategoryId(idValue(value?.primary?.id));
    }, [value?.primary?.id]);

    const selectCategory = (categoryId, category) => {
        const nextCategory = category ? { ...category, id: category.id ?? categoryId } : null;

        setSelectedCategory(nextCategory);
        setSelectedCategoryId(category ? idValue(categoryId) : "");
        onChange?.({
            primary: nextCategory,
            additional: [],
        });
    };

    return (
        <div className="space-y-2">
            <input
                type="hidden"
                name="primary_category_id"
                value={selectedCategoryId}
                required={required}
                data-error="Category is required"
                readOnly
            />
            {loadOptions ? (
                <div className="space-y-1">
                    <label className="block text-sm font-semibold">Category <span className="text-red-500">*</span></label>
                    <input className="common-input-text min-h-10 w-full rounded-br8 border px-3 py-2 text-sm" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search categories" aria-label="Search categories" />
                    <select className="common-input-text min-h-10 w-full rounded-br8 border px-3 py-2 text-sm" value={selectedCategoryId} onChange={(event) => {
                        const category = [selectedCategory, ...options].find((item) => String(item?.id) === event.target.value);
                        selectCategory(event.target.value, category);
                    }} aria-label="Product category">
                        <option value="">Select a category</option>
                        {[selectedCategory, ...options].filter((item, index, all) => item && all.findIndex((entry) => entry?.id === item.id) === index).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                    </select>
                </div>
            ) : <CategoryPicker
                value={selectedCategoryId}
                onChange={selectCategory}
                module="ecommerce"
                name="product_category_picker"
                label="Category"
                placeholder="Search any category or nested category..."
                initialOptions={selectedCategory ? [selectedCategory] : []}
                minSearchLength={0}
                treeView
            />}
        </div>
    );
}
