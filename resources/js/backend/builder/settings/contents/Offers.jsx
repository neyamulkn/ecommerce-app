import { getOfferCardContent } from '../../widgets/helpers/offerCardContent';
import createContentEditor from '../factory/createContentEditor';

export default createContentEditor({
    fields: [
        { name: 'title', label: 'Title', placeholder: 'Discounts & Offers' },
    ],
    collections: [{
        key: 'items', title: 'Offers', itemLabel: 'Offer', addButtonPosition: 'bottom',
        defaultItem: { contentType: 'both', display: 'image', image: '', media: { imageSource: 'none', image: '' }, title: 'New offer', description: '', linkBehavior: 'button', buttonText: 'View offer', buttonLink: '' },
        fields: [
            { name: 'contentType', label: 'Content type', type: 'select', default: 'both', options: [
                { value: 'image', label: 'Image only' },
                { value: 'both', label: 'Image with details' },
            ] },
            { name: 'title', label: 'Offer title', placeholder: 'Unbeatable Holiday Deals!', visibleWhen: (item) => item.contentType !== 'image' },
            { name: 'display', label: 'Show first', type: 'select', default: 'image', visibleWhen: (item) => getOfferCardContent(item).canReveal, options: [
                { value: 'image', label: 'Image' },
                { value: 'text', label: 'Details' },
            ] },
            { name: 'image', label: 'Offer image', type: 'image' },
            { name: 'subtitle', label: 'Highlight line', placeholder: 'Early Bird Discount – Save Up to 20%.', visibleWhen: (item) => item.contentType !== 'image' },
            { name: 'description', label: 'Description', type: 'textarea', placeholder: 'Describe this offer.', visibleWhen: (item) => item.contentType !== 'image' },
            { name: 'linkBehavior', label: 'Link behavior', type: 'select', default: 'button', visibleWhen: (item) => !getOfferCardContent(item).canReveal, options: [
                { value: 'button', label: 'Button only' },
                { value: 'card', label: 'Full card' },
            ] },
            { name: 'buttonText', label: 'Button text', placeholder: 'View offers' },
            { name: 'buttonLink', label: 'Link', type: 'url', placeholder: '/offers', visibleWhen: (item) => Boolean(item.buttonText) || (item.linkBehavior === 'card' && !getOfferCardContent(item).canReveal) },
            { name: 'media', label: 'Details image / icon', type: 'media', group: 'Optional image / icon', visibleWhen: (item) => item.contentType !== 'image' },
        ],
    }],
});

