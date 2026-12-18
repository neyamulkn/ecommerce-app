import { useEffect, useState } from "react";

import MultiSelectDropdown from "@backend/components/input/MultiSelectDropdown";

import { ecommerceCollectionService } from "../../services/ecommerceCollectionService";

export default function ProductCollectionSelect({ value = [], onChange }) {
    const [options, setOptions] = useState([]);
    const [search, setSearch] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const selectedKey = JSON.stringify(value);

    useEffect(() => {
        let active = true;
        const timer = setTimeout(() => {
            setLoading(true);
            setError("");
            ecommerceCollectionService
                .options({ search, selected_ids: JSON.parse(selectedKey) })
                .then(({ data }) => {
                    if (
                        active
                    )
                        setOptions(
                            (data.data || []).map((collection) => ({
                                value: collection.id,
                                label: collection.title,
                            }))
                        );
                })
                .catch(() => {
                    if (active) setError("Unable to load collections.");
                })
                .finally(() => {
                    if (active) setLoading(false);
                });
        }, 250);

        return () => {
            active = false;
            clearTimeout(timer);
        };
    }, [search, selectedKey]);

    return (
        <div>
            <MultiSelectDropdown
                name="collection_ids"
                value={value}
                options={options}
                placeholder="Select manual collections"
                searchPlaceholder="Search collections..."
                loading={loading}
                onSearchChange={setSearch}
                onChange={(values) => onChange(values.map(Number))}
            />
            <p className="mt-1 text-xs text-slate-500">
                Dynamic collections are assigned automatically from their rules.
            </p>
            {error ? <p className="mt-1 text-xs text-red-600">{error}</p> : null}
        </div>
    );
}
