import MiniTextEditor from '@backend/components/text-editor/MiniTextEditor';

import createContentEditor from '../factory/createContentEditor';

export default createContentEditor({
    fields: [
        { name: 'media', label: 'Icon / Image', type: 'media' },
        { name: 'imageAlt', label: 'Image description', visibleWhen: (content) => ['url', 'upload'].includes(content.media?.imageSource) },
        { name: 'badgeText', label: 'Badge text', placeholder: '4.9', help: 'Leave empty to show the icon or image without a badge.' },
        { name: 'html', label: 'Text', render: ({ value, onChange }) => <MiniTextEditor value={value || ''} onChange={onChange} allowColor semanticHtml /> },
        { name: 'link', label: 'Link', type: 'url', group: 'Optional link', placeholder: '/reviews' },
        { name: 'linkText', label: 'Link text', group: 'Optional link', placeholder: 'Read reviews' },
        { name: 'newTab', label: 'Open in new tab', type: 'switch', group: 'Optional link' },
    ],
});
