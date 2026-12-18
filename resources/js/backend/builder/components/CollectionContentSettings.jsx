import GroupHeader from "@backend/builder/settings/controls/GroupHeader";

export const collectionInputClass = "w-full rounded border border-gray-200 px-3 py-2 text-sm";

export function CollectionField({ label, help, children }) {
    return (
        <label className="mb-3 block">
            <span className="mb-1 block text-xs font-semibold text-gray-600">{label}</span>
            {children}
            {help ? (
                <small className="mt-1 block text-[11px] leading-4 text-gray-400">{help}</small>
            ) : null}
        </label>
    );
}

export default function CollectionContentSettings({ content = {}, onChange, sourceControls }) {
    return (
        <>
            <GroupHeader title="Heading & Text">
                <CollectionField label="Section label" help="Optional small text above the title.">
                    <input
                        className={collectionInputClass}
                        value={content.eyebrow || ""}
                        onChange={(event) => onChange("eyebrow", event.target.value)}
                    />
                </CollectionField>
                <CollectionField label="Title" help="Leave blank to hide the title.">
                    <input
                        className={collectionInputClass}
                        value={content.title || ""}
                        onChange={(event) => onChange("title", event.target.value)}
                    />
                </CollectionField>
                <CollectionField label="Subtitle">
                    <textarea
                        className={collectionInputClass}
                        rows={3}
                        value={content.subtitle || ""}
                        onChange={(event) => onChange("subtitle", event.target.value)}
                    />
                </CollectionField>
            </GroupHeader>
            <GroupHeader title="Content Source">{sourceControls}</GroupHeader>
            <GroupHeader title="View All Button">
                <CollectionField label="Button text" help="Leave blank to hide the button.">
                    <input
                        className={collectionInputClass}
                        value={content.buttonText || ""}
                        onChange={(event) => onChange("buttonText", event.target.value)}
                    />
                </CollectionField>
                <CollectionField label="Button link">
                    <input
                        className={collectionInputClass}
                        value={content.buttonLink || ""}
                        onChange={(event) => onChange("buttonLink", event.target.value)}
                    />
                </CollectionField>
            </GroupHeader>
        </>
    );
}
