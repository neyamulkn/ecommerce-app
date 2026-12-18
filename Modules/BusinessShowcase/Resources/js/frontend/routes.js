export default [
    {
        path: '/products',
        page: 'products/ProductListPage',
    },
    {
        path: '/products/:slug',
        page: 'products/ProductDetailsPage',
    },
    {
        path: '/projects',
        page: 'projects/ProjectListPage',
    },
    {
        path: '/projects/:slug',
        page: 'projects/ProjectDetailsPage',
    },
    {
        path: '/services',
        page: 'services/ServiceListPage',
    },
    {
        path: '/services/:slug',
        page: 'services/ServiceDetailsPage',
    },
    {
        path: '/clients',
        page: 'clients/ClientListPage',
    },
];
