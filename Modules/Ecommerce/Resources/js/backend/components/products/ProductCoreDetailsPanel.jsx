import { Plus, Trash2 } from "lucide-react";

import FormSection from "@backend/components/forms/FormSection";
import { Button } from "@backend/components/ui/button";

const inputClass = "common-input-text min-h-10 w-full rounded-br8 border border-cGray200 bg-white px-3 py-2 text-sm leading-5 outline-none transition-all duration-200 focus:border-cPrimary600 dark:border-cDarkCharcoal dark:bg-cDarkView";

export default function ProductCoreDetailsPanel({ specificationGroups, setSpecificationGroups }) {
    const updateGroup = (groupIndex, field, value) => setSpecificationGroups((current) => current.map((group, index) => index === groupIndex ? { ...group, [field]: value } : group));
    const updateSpecification = (groupIndex, itemIndex, field, value) => setSpecificationGroups((current) => current.map((group, index) => index === groupIndex ? {
        ...group,
        items: group.items.map((item, position) => position === itemIndex ? { ...item, [field]: value } : item),
    } : group));
    const addSpecification = (groupIndex) => setSpecificationGroups((current) => current.map((group, index) => index === groupIndex ? { ...group, items: [...group.items, { name: "", value: "" }] } : group));
    const removeSpecification = (groupIndex, itemIndex) => setSpecificationGroups((current) => current.map((group, index) => index === groupIndex ? { ...group, items: group.items.filter((_, position) => position !== itemIndex) } : group));

    return (
        <FormSection title="Grouped specifications">
            <p className="text-xs leading-5 text-cTextLightGray">Organize technical details into groups. Add a “Package contents” group only when the product needs it.</p>
            <div className="space-y-4">
                {specificationGroups.map((group, groupIndex) => (
                    <div key={groupIndex} className="rounded-br8 border border-cGray100 bg-cGray50 p-3 dark:border-cDarkCharcoal dark:bg-cDarkView sm:p-4">
                        <div className="mb-3 flex items-center gap-2">
                            <input className={`${inputClass} font-semibold`} value={group.name} onChange={(event) => updateGroup(groupIndex, "name", event.target.value)} placeholder="Group name, e.g. General" />
                            <Button type="button" variant="outline" title="Remove specification group" className="h-10 w-10 shrink-0 p-0 text-red-600" onClick={() => setSpecificationGroups((current) => current.filter((_, index) => index !== groupIndex))}><Trash2 size={14} /></Button>
                        </div>
                        <div className="space-y-2">
                            {group.items.map((item, itemIndex) => (
                                <div key={itemIndex} className="flex flex-col gap-2 rounded-br8 border border-cGray100 bg-white p-2 dark:border-cDarkCharcoal dark:bg-cDarkBody sm:flex-row sm:items-center">
                                    <input className={inputClass} value={item.name} onChange={(event) => updateSpecification(groupIndex, itemIndex, "name", event.target.value)} placeholder="Specification name" />
                                    <input className={inputClass} value={item.value} onChange={(event) => updateSpecification(groupIndex, itemIndex, "value", event.target.value)} placeholder="Specification value" />
                                    <Button type="button" variant="outline" title="Remove specification" className="h-10 w-10 shrink-0 p-0 text-red-600" onClick={() => removeSpecification(groupIndex, itemIndex)}><Trash2 size={14} /></Button>
                                </div>
                            ))}
                        </div>
                        <Button type="button" variant="outline" className="mt-3 gap-2" onClick={() => addSpecification(groupIndex)}><Plus size={14} /> Add specification</Button>
                    </div>
                ))}
            </div>
            <Button type="button" variant="outline" className="gap-2" onClick={() => setSpecificationGroups((current) => [...current, { name: "", items: [{ name: "", value: "" }] }])}><Plus size={15} /> Add specification group</Button>
        </FormSection>
    );
}
