import BusinessShowcaseCollectionStyleSettings from '../../../components/BusinessShowcaseCollectionStyleSettings';

export default function BusinessShowcaseProducts(props) {
    return <BusinessShowcaseCollectionStyleSettings {...props} displayModeControl defaults={{ desktop: 4, tablet: 2, mobile: 1 }} titleDefaults={{ desktop: 16, tablet: 15, mobile: 14 }} displayOptions={[
        { key: 'showDescription', label: 'Show description', defaultValue: true },
        { key: 'showRating', label: 'Show rating', defaultValue: true },
        { key: 'showPrice', label: 'Show price / price on request', defaultValue: true },
        { key: 'showDetails', label: 'Show details button', defaultValue: true },
    ]} />;
}
