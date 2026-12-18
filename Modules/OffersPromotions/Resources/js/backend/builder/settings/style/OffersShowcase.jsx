import CollectionStyleSettings from '@backend/builder/components/CollectionStyleSettings';

export default function OffersShowcase(props) {
    return <CollectionStyleSettings {...props} contentOptions={[
        { key: 'showDescription', label: 'Show description', defaultValue: true },
        { key: 'showCountdown', label: 'Show time remaining', defaultValue: true },
    ]} />;
}
