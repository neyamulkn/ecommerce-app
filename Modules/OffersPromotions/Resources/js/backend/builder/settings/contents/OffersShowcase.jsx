import { useEffect, useState } from 'react';

import CollectionContentSettings, { CollectionField, collectionInputClass } from '@backend/builder/components/CollectionContentSettings';

import { offerService } from '../../../services/offerService';

export default function OffersShowcase({ section, handleContentChange }) {
    const content = section?.content || {};
    const [types, setTypes] = useState([]);

    useEffect(() => {
        let active = true;
        offerService.metadata()
            .then(({ data }) => { if (active) setTypes(data.data?.benefit_types || []); })
            .catch(() => { if (active) setTypes([]); });
        return () => { active = false; };
    }, []);

    const sourceControls = <>
        <CollectionField label="Customer benefit" help="New registered benefits appear here automatically.">
            <select className={collectionInputClass} value={content.benefit_type || ''} onChange={(event) => handleContentChange('benefit_type', event.target.value)}>
                <option value="">All active offers</option>
                {types.map((type) => <option value={type.value} key={type.value}>{type.label}</option>)}
            </select>
        </CollectionField>
        <CollectionField label="Order">
            <select className={collectionInputClass} value={content.sort || 'priority'} onChange={(event) => handleContentChange('sort', event.target.value)}>
                <option value="priority">Recommended priority</option>
                <option value="ending">Ending soon</option>
                <option value="latest">Newest first</option>
            </select>
        </CollectionField>
        <CollectionField label="Maximum offers" help="Keep this small for a fast homepage."><input type="number" min="1" max="12" className={collectionInputClass} value={Number(content.limit) || 8} onChange={(event) => handleContentChange('limit', Number(event.target.value))} /></CollectionField>
    </>;
    return <CollectionContentSettings content={content} onChange={handleContentChange} sourceControls={sourceControls} />;
}
