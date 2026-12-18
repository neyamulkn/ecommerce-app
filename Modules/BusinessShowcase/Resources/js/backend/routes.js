/**
 * Backend route registry for this module.
 *
 * `path` is relative to `/admin`, `page` must match a component exported
 * from `Resources/js/backend/pages`, `title` controls the browser tab, and
 * `permission` is enforced before the page renders.
 *
 * Add one explicit object per page; do not derive titles from URL slugs.
 */
export default [
    {
        path: "business-showcase",
        page: "BusinessShowcaseDashboard",
        title: "Business Showcase Dashboard",
        permission: "business-showcase-dashboard",
    },
    {
        path: "business-showcase/products",
        page: "BusinessShowcaseProductList",
        title: "Business Showcase Products",
        permission: "business-showcase-products",
    },
    {
        path: "business-showcase/products/create",
        page: "BusinessShowcaseProductForm",
        title: "Create Product",
        permission: "business-showcase-products-create",
    },
    {
        path: "business-showcase/products/:id/edit",
        page: "BusinessShowcaseProductForm",
        title: "Edit Product",
        permission: "business-showcase-products-edit",
    },
    {
        path: "business-showcase/brands",
        page: "BusinessShowcaseBrandList",
        title: "Business Showcase Brands",
        permission: "business-showcase-brands",
    },
    {
        path: "business-showcase/reviews",
        page: "BusinessShowcaseReviewList",
        title: "Business Showcase Reviews",
        permission: "business-showcase-reviews",
    },
    {
        path: "business-showcase/services",
        page: "BusinessShowcaseServiceList",
        title: "Business Showcase Services",
        permission: "business-showcase-services",
    },
    {
        path: "business-showcase/services/create",
        page: "BusinessShowcaseServiceForm",
        title: "Create Service",
        permission: "business-showcase-services-create",
    },
    {
        path: "business-showcase/services/:id/edit",
        page: "BusinessShowcaseServiceForm",
        title: "Edit Service",
        permission: "business-showcase-services-edit",
    },
    {
        path: "business-showcase/projects",
        page: "BusinessShowcaseProjectList",
        title: "Business Showcase Projects",
        permission: "business-showcase-projects",
    },
    {
        path: "business-showcase/projects/create",
        page: "BusinessShowcaseProjectForm",
        title: "Create Project",
        permission: "business-showcase-projects-create",
    },
    {
        path: "business-showcase/projects/:id/edit",
        page: "BusinessShowcaseProjectForm",
        title: "Edit Project",
        permission: "business-showcase-projects-edit",
    },
    {
        path: "business-showcase/clients",
        page: "BusinessShowcaseClientList",
        title: "Clients and Partners",
        permission: "business-showcase-clients",
    },
    {
        path: "business-showcase/clients/create",
        page: "BusinessShowcaseClientForm",
        title: "Create Client or Partner",
        permission: "business-showcase-clients-create",
    },
    {
        path: "business-showcase/clients/:id/edit",
        page: "BusinessShowcaseClientForm",
        title: "Edit Client or Partner",
        permission: "business-showcase-clients-edit",
    },
];
