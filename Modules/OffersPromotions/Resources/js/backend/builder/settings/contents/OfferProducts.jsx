import { useMemo } from 'react';

import CollectionContentSettings, { CollectionField, collectionInputClass } from '@backend/builder/components/CollectionContentSettings';
import AsyncSearchableSelect from '@backend/components/input/AsyncSearchableSelect';
import EcommerceRecordPicker from '@module/Ecommerce/Resources/js/backend/pages/coupons/components/CouponRecordPicker';

import { offerService } from '../../../services/offerService';

export function OfferProductSourceControls({ content = {}, onChange }) {
    const requestData = useMemo(
        () => ({ offer_id: Number(content.offerId) || undefined }),
        [content.offerId],
    );
    const sourceMode = content.sourceMode || 'eligible';

    const changeOffer = (value, option) => {
        const offer = option?.raw;
        onChange('offerId', value ? Number(value) : '');
        onChange('offerSlug', offer?.slug || '');
        onChange('offerName', offer?.title || '');
        onChange('productIds', []);
        if (!content.buttonLink || content.buttonLink === '/offers' || content.buttonLink.startsWith('/offers/')) {
            onChange('buttonLink', offer ? `/offers/${offer.slug}` : '');
        }
    };

    return <>
        <CollectionField label="Offer" help="Only active offers are available on the storefront.">
            <AsyncSearchableSelect
                endpoint={offerService.optionEndpoint}
                value={content.offerId || ''}
                initialOptions={content.offerId ? [{
                    value: content.offerId,
                    label: content.offerName || content.offerSlug || `Offer #${content.offerId}`,
                    slug: content.offerSlug,
                }] : []}
                descriptionKey="description"
                placeholder="Select an offer"
                searchPlaceholder="Search offers..."
                emptyText="No active offers found"
                limit={30}
                onChange={changeOffer}
            />
        </CollectionField>
        <CollectionField label="Products to show" help="Every mode remains restricted by the selected offer's eligibility rules.">
            <select
                className={collectionInputClass}
                value={sourceMode}
                onChange={(event) => {
                    onChange('sourceMode', event.target.value);
                    if (event.target.value !== 'selected') onChange('productIds', []);
                }}
            >
                <option value="eligible">Eligible products</option>
                <option value="selected">Selected products</option>
                <option value="random">Random rotation</option>
                <option value="category_mix">One product per category</option>
            </select>
        </CollectionField>
        {sourceMode === 'selected' ? (
            content.offerId ? (
                <CollectionField label="Product selection" help="Search is server-side. You can select up to 24 eligible products.">
                    <EcommerceRecordPicker
                        type="products"
                        dataService={offerService}
                        requestData={requestData}
                        maxSelected={24}
                        value={content.productIds || []}
                        onChange={(value) => onChange('productIds', value)}
                    />
                </CollectionField>
            ) : (
                <p className="mb-3 rounded border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                    Select an offer before choosing products.
                </p>
            )
        ) : null}
        <CollectionField label="Maximum products" help="Homepage sections should usually show 7–12 products.">
            <input
                type="number"
                min="1"
                max="24"
                className={collectionInputClass}
                value={Number(content.limit) || 8}
                onChange={(event) => onChange('limit', Number(event.target.value))}
            />
        </CollectionField>
    </>;
}

export default function OfferProducts({ section, handleContentChange }) {
    const content = section?.content || {};

    return (
        <CollectionContentSettings
            content={content}
            onChange={handleContentChange}
            sourceControls={(
                <OfferProductSourceControls content={content} onChange={handleContentChange} />
            )}
        />
    );
}
