import { useEffect, useState } from 'react';

import BusinessShowcaseCollectionContentSettings, { Field, inputClass } from '../../../components/BusinessShowcaseCollectionContentSettings';
import { businessShowcaseProductService } from '../../../services/businessShowcaseService';

export default function BusinessShowcaseProducts(props) {
    const [options, setOptions] = useState({ categories: [], brands: [] });
    const content = props.section?.content || {};

    useEffect(() => {
        let active = true;
        businessShowcaseProductService.options()
            .then((response) => { if (active) setOptions(response.data?.data || {}); })
            .catch(() => { if (active) setOptions({ categories: [], brands: [] }); });
        return () => { active = false; };
    }, []);

    const sourceFields = <>
        <Field label="Category" help="Optional. Show products from one category.">
            <select className={inputClass} value={content.category || ''} onChange={(event) => props.handleContentChange('category', event.target.value)}>
                <option value="">All categories</option>
                {(options.categories || []).map((category) => <option value={category.slug} key={category.id}>{category.name}</option>)}
            </select>
        </Field>
        <Field label="Brand" help="Optional. Show products from one brand.">
            <select className={inputClass} value={content.brand || ''} onChange={(event) => props.handleContentChange('brand', event.target.value)}>
                <option value="">All brands</option>
                {(options.brands || []).map((brand) => <option value={brand.slug} key={brand.id}>{brand.name}</option>)}
            </select>
        </Field>
    </>;

    return <BusinessShowcaseCollectionContentSettings {...props} itemLabel="products" max={24} sourceFields={sourceFields} />;
}
