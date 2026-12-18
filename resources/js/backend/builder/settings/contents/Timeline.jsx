import MiniTextEditor from '@backend/components/text-editor/MiniTextEditor';

import createContentEditor from '../factory/createContentEditor';

export default createContentEditor({
    fields: [
        { name: 'title', label: 'Title', group: 'Heading' },
        { name: 'description', label: 'Description', type: 'textarea', group: 'Heading' },
    ],
    collections: [{
        key: 'items',
        title: 'Timeline items',
        itemLabel: 'Item',
        addButtonPosition: 'bottom',
        defaultItem: { label: '', title: 'New milestone', description: '', image: '' },
        fields: [
            { name: 'label', label: 'Label', placeholder: '2024, 11:25 PM, Step 1', help: 'Short text next to the marker: a year, a time, a step.' },
            { name: 'title', label: 'Title' },
            { name: 'image', label: 'Image (optional)', type: 'image' },
            { name: 'description', label: 'Description', render: ({ value, onChange }) => <MiniTextEditor value={value || ''} onChange={onChange} placeholder="Write the milestone..." minHeight={100} /> },
        ],
    }],
});
