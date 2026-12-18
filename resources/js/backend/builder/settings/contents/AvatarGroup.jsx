import MiniTextEditor from '@backend/components/text-editor/MiniTextEditor';

import createContentEditor from '../factory/createContentEditor';
import { hasContent } from '../utils/contentVisibility';

export default createContentEditor({
    fields: [
        { name: 'label', label: 'Group description', placeholder: 'Happy customers' },
        { name: 'badgeText', label: 'Badge text (optional)', placeholder: '+', help: 'Leave empty to hide the badge.' },
        { name: 'html', label: 'Text (optional)', render: ({ value, onChange }) => <MiniTextEditor value={value || ''} onChange={onChange} semanticHtml /> },
    ],
    collections: [{
        key: 'images', title: 'Images', itemLabel: 'Image', addLabel: 'Add image', maxItems: 20,
        defaultItem: { image: '', alt: '' },
        fields: [
            { name: 'image', label: 'Image', type: 'image' },
            { name: 'alt', label: 'Image description', visibleWhen: (item) => hasContent(item.image) },
        ],
    }],
});
