import createContentEditor from '../factory/createContentEditor';

export default createContentEditor({ fields: [
    { name: 'title', label: 'Heading', group: 'Heading', placeholder: 'Optional heading' },
    { name: 'description', label: 'Description', type: 'textarea', group: 'Heading' },
    { name: 'emailLabel', label: 'Email label', group: 'Email field', placeholder: 'Leave empty to hide the label' },
    { name: 'emailPlaceholder', label: 'Placeholder', group: 'Email field', placeholder: 'Email address' },
    { name: 'showName', label: 'Include name field', type: 'switch', default: false, group: 'Name field' },
    { name: 'nameLabel', label: 'Name label', group: 'Name field', visibleWhen: (values) => values.showName },
    { name: 'namePlaceholder', label: 'Placeholder', group: 'Name field', visibleWhen: (values) => values.showName },
    { name: 'buttonMode', label: 'Button display', type: 'select', default: 'text', group: 'Subscribe button', options: [{ value: 'text', label: 'Text' }, { value: 'icon', label: 'Icon' }, { value: 'both', label: 'Text & icon' }] },
    { name: 'buttonText', label: 'Button text', group: 'Subscribe button', placeholder: 'Subscribe' },
    { name: 'buttonIcon', label: 'Button icon', type: 'select', group: 'Subscribe button', default: 'Send', visibleWhen: (values) => ['icon','both'].includes(values.buttonMode), options: [{ value: 'Send', label: 'Send' }, { value: 'ArrowRight', label: 'Arrow' }, { value: 'Mail', label: 'Envelope' }] },
    { name: 'note', label: 'Note below form', type: 'textarea', group: 'Messages', placeholder: 'Leave empty to hide' },
    { name: 'noteIcon', label: 'Note icon', type: 'select', group: 'Messages', visibleWhen: (values) => Boolean(values.note), options: [{ value: '', label: 'No icon' }, { value: 'Bell', label: 'Bell' }] },
    { name: 'successMessage', label: 'Success message', group: 'Messages', placeholder: 'Thanks for subscribing!' },
] });
