const zeroBox = {
    desktop: { top: '0px', right: '0px', bottom: '0px', left: '0px' },
    tablet: { top: '0px', right: '0px', bottom: '0px', left: '0px' },
    mobile: { top: '0px', right: '0px', bottom: '0px', left: '0px' },
};

const spacing = (desktop, tablet, mobile) => ({
    desktop: { top: `${desktop}px`, right: '24px', bottom: `${desktop}px`, left: '24px' },
    tablet: { top: `${tablet}px`, right: '20px', bottom: `${tablet}px`, left: '20px' },
    mobile: { top: `${mobile}px`, right: '16px', bottom: `${mobile}px`, left: '16px' },
});

const baseSettings = (background, padding) => ({
    background: { type: 'color', color: background },
    padding,
    margin: zeroBox,
    borderStyle: 'none',
    borderColor: 'transparent',
    borderWidth: zeroBox,
    borderRadius: zeroBox,
    opacity: 100,
    visibility: { desktop: true, tablet: true, mobile: true },
    cssId: '',
    customClass: '',
    customCSS: '',
});

export default [
    {
        id: 'section',
        title: 'Section',
        source: 'theme',
        widgets: [
            {
                type: 'Hero',
                label: 'Hero Section',
                icon: 'Layout',
                availableIn: ['page'],
                defaultContent: {
                    badgeText: 'GoFly',
                    title: 'Launch your business online with confidence.',
                    subtitle: 'A modern toolkit to plan, launch and grow your business — flexible sections, clean design, and settings that make it your own.',
                    buttonText: 'Get started',
                    buttonLink: '#',
                    secondaryButtonText: 'Learn more',
                    secondaryButtonLink: '#features',
                },
                fields: [
                    { name: 'badgeText', label: 'Badge Text' },
                    { name: 'title', label: 'Title' },
                    { name: 'subtitle', label: 'Subtitle', type: 'textarea' },
                    { name: 'buttonText', label: 'Primary Button Text' },
                    { name: 'buttonLink', label: 'Primary Button Link', type: 'url' },
                    { name: 'secondaryButtonText', label: 'Secondary Button Text' },
                    { name: 'secondaryButtonLink', label: 'Secondary Button Link', type: 'url' },
                ],
                defaultSettings: {
                    ...baseSettings('#0B1220', spacing(104, 84, 68)),
                    themeHero: {
                        contentWidth: 880,
                        alignment: {
                            desktop: 'center',
                            tablet: 'center',
                            mobile: 'center',
                        },
                        titleColor: '#FFFFFF',
                        subtitleColor: '#C9CEDB',
                        accentColor: '#5EEAD4',
                        buttonBackground: '#4F46E5',
                        buttonTextColor: '#FFFFFF',
                        secondaryButtonText: '#FFFFFF',
                        secondaryButtonBorder: 'rgba(255,255,255,0.35)',
                        buttonRadius: 12,
                    },
                },
            },
            {
                type: 'Features',
                label: 'Features',
                icon: 'Star',
                availableIn: ['page'],
                defaultContent: {
                    eyebrow: 'Why GoFly',
                    title: 'Everything you need, built in.',
                    description: 'Purpose-built tools that help your team plan, launch and grow without switching between a dozen apps.',
                    features: [
                        { icon: 'Zap', title: 'Fast setup', description: 'Get a polished site live in minutes with ready-made sections.' },
                        { icon: 'ShieldCheck', title: 'Reliable by design', description: 'Built on solid foundations so your site stays fast and secure.' },
                        { icon: 'Headset', title: 'Real support', description: 'A team ready to help whenever you need a hand.' },
                    ],
                },
                fields: [],
                defaultSettings: {
                    ...baseSettings('#FFFFFF', spacing(88, 72, 56)),
                    themeFeatures: {
                        contentWidth: 1152,
                        columns: {
                            desktop: 3,
                            tablet: 2,
                            mobile: 1,
                        },
                        gap: 24,
                        cardRadius: 20,
                        eyebrowColor: '#4F46E5',
                        titleColor: '#0B1220',
                        descriptionColor: '#5B6478',
                        cardBackground: '#FFFFFF',
                        cardBorder: '#EEF0F6',
                        cardTitle: '#0B1220',
                        cardText: '#5B6478',
                        iconColor: '#4F46E5',
                        iconBackground: '#EEF2FF',
                    },
                },
            },
            {
                type: 'Testimonials',
                label: 'Testimonials',
                icon: 'MessageSquareQuote',
                availableIn: ['page'],
                defaultContent: {
                    eyebrow: 'Testimonials',
                    title: 'Loved by our customers',
                    items: [
                        {
                            quote: 'GoFly made it incredibly easy to get our site live. The sections looked great right away.',
                            name: 'Amelia Carter',
                            role: 'Founder, Northwind Studio',
                            rating: 5,
                        },
                        {
                            quote: 'The builder settings gave us full control without needing a developer for every change.',
                            name: 'Daniel Osei',
                            role: 'Operations Lead, Brightpath',
                            rating: 5,
                        },
                        {
                            quote: 'Support was fast and the platform just works. Exactly what our team needed.',
                            name: 'Sara Kim',
                            role: 'Marketing Manager, Loop Co.',
                            rating: 4,
                        },
                    ],
                },
                fields: [],
                defaultSettings: {
                    ...baseSettings('#FFFFFF', spacing(88, 72, 56)),
                    themeTestimonials: {
                        contentWidth: 1152,
                        columns: {
                            desktop: 3,
                            tablet: 2,
                            mobile: 1,
                        },
                        gap: 24,
                        cardRadius: 20,
                        eyebrowColor: '#4F46E5',
                        titleColor: '#0B1220',
                        cardBackground: '#F6F7FB',
                        cardBorder: '#EEF0F6',
                        quoteColor: '#333B4D',
                        nameColor: '#0B1220',
                        roleColor: '#5B6478',
                        avatarBackground: '#EEF2FF',
                        avatarColor: '#4F46E5',
                    },
                },
            },
        ],
    },
];
