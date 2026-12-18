const ecommerceWidgetList = [
    {
        id: 'ecommerce',
        title: 'Ecommerce',
        source: 'module',
        moduleKey: 'ecommerce',
        widgets: [
            {
                type: 'EcommerceProducts',
                label: 'Products',
                icon: 'ShoppingBag',
                sortOrder: 10,
                availableIn: ['page'],
                defaultContent: {
                    eyebrow: 'Shop',
                    title: 'Latest products',
                    subtitle: 'Fresh arrivals picked for you.',
                    sort: 'latest',
                    category: '',
                    limit: 8,
                    buttonText: 'View All Products',
                    buttonLink: '/products',
                },
                defaultSettings: {
                    columnsByDevice: { desktop: 4, tablet: 2, mobile: 1 },
                    displayMode: 'grid',
                    showSliderArrows: true,
                    cardGapByDevice: { desktop: 20, tablet: 16, mobile: 12 },
                    sectionPaddingByDevice: {
                        desktop: { top: 56, bottom: 56 },
                        tablet: { top: 48, bottom: 48 },
                        mobile: { top: 40, bottom: 40 },
                    },
                    headingAlignment: 'center',
                    background: { type: 'color', color: 'transparent' },
                },
                fields: [],
            },
        ],
    },
];

export default ecommerceWidgetList;
