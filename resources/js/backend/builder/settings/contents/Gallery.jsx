import { VIDEO_SOURCE_OPTIONS } from '@backend/components/media/video/videoUtils';

import createContentEditor from '../factory/createContentEditor';

export default createContentEditor({
    fields: [
        { name: 'title', label: 'Section title', group: 'Heading', placeholder: 'Customer moments' },
        { name: 'subtitle', label: 'Description', type: 'textarea', group: 'Heading', placeholder: 'Introduce your gallery (optional)' },
    ],
    collections: [{
        key: 'items', title: 'Gallery items', itemLabel: 'Item', addButtonPosition: 'bottom',
        defaultItem: (index) => ({ mediaType: 'image', sourceType: 'local', url: '', title: `Moment ${index + 1}`, alt: '', category: '' }),
        fields: [
            { name: 'mediaType', label: 'Media type', type: 'select', default: 'image', options: [
                { value: 'image', label: 'Image', help: 'Choose an image from the media library or paste its URL.' },
                { value: 'video', label: 'Video', help: 'Visitors can open this video in the gallery popup.' },
            ] },
            { name: 'url', label: 'Image', type: 'image', visibleWhen: (item) => item.mediaType !== 'video' },
            { name: 'sourceType', label: 'Video source', type: 'select', default: 'local', options: VIDEO_SOURCE_OPTIONS, visibleWhen: (item) => item.mediaType === 'video' },
            { name: 'url', label: 'Video', type: 'video', sourceField: 'sourceType', visibleWhen: (item) => item.mediaType === 'video' },
            { name: 'poster', label: 'Preview image (optional)', type: 'image', visibleWhen: (item) => item.mediaType === 'video', help: 'Used as the video thumbnail. Local videos can preview without one.' },
            { name: 'badgeImage', label: 'Corner badge (optional)', type: 'image', help: 'A small round logo shown in the top-left corner of the tile.' },
            { name: 'title', label: 'Caption', placeholder: 'A day in Bali' },
            { name: 'description', label: 'Description', type: 'textarea', placeholder: 'Describe this moment' },
            { name: 'category', label: 'Category', placeholder: 'Adventure', help: 'Items with the same category share a filter button.', visibleWhen: (_, context) => context.settings.gallery?.showFilters === true },
        ],
    }],
});
