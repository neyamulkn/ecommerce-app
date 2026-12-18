import CollectionContentSettings, { CollectionField, collectionInputClass } from '@backend/builder/components/CollectionContentSettings';

function ProductSourceControls({ content = {}, onChange }) {
    return <>
        <CollectionField label="Order" help="Only published products are shown.">
            <select className={collectionInputClass} value={content.sort || 'latest'} onChange={(event) => onChange('sort', event.target.value)}>
                <option value="latest">Newest first</option>
                <option value="name">Name A–Z</option>
                <option value="price_low">Price: low to high</option>
                <option value="price_high">Price: high to low</option>
            </select>
        </CollectionField>
        <CollectionField label="Category slug" help="Leave empty to show products from every category.">
            <input className={collectionInputClass} value={content.category || ''} onChange={(event) => onChange('category', event.target.value.trim())} placeholder="e.g. electronics" />
        </CollectionField>
        <CollectionField label="Maximum products" help="Homepage sections should usually show 4–12 products.">
            <input type="number" min="1" max="24" className={collectionInputClass} value={Number(content.limit) || 8} onChange={(event) => onChange('limit', Number(event.target.value))} />
        </CollectionField>
    </>;
}

export default function EcommerceProducts({ section, handleContentChange }) {
    const content = section?.content || {};

    return (
        <CollectionContentSettings
            content={content}
            onChange={handleContentChange}
            sourceControls={<ProductSourceControls content={content} onChange={handleContentChange} />}
        />
    );
}
