import BusinessShowcaseCollectionStyleSettings from '../../../components/BusinessShowcaseCollectionStyleSettings';

export default function BusinessShowcaseCategories(props) {
    return <BusinessShowcaseCollectionStyleSettings {...props} displayModeControl defaults={{ desktop: 3, tablet: 2, mobile: 2 }} titleDefaults={{ desktop: 17, tablet: 16, mobile: 14 }} displayOptions={[
        { key: 'showDescription', label: 'Show category description', defaultValue: true },
        { key: 'showProductCount', label: 'Show product count', defaultValue: false },
    ]} />;
}
