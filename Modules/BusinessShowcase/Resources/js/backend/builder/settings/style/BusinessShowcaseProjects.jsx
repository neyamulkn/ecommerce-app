import BusinessShowcaseCollectionStyleSettings from '../../../components/BusinessShowcaseCollectionStyleSettings';

export default function BusinessShowcaseProjects(props) {
    return <BusinessShowcaseCollectionStyleSettings {...props} displayModeControl defaults={{ desktop: 3, tablet: 2, mobile: 2 }} titleDefaults={{ desktop: 16, tablet: 15, mobile: 14 }} displayOptions={[
        { key: 'showDescription', label: 'Show description', defaultValue: true },
        { key: 'showDate', label: 'Show completion year', defaultValue: true },
    ]} />;
}
