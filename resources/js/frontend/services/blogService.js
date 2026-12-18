import api from "@frontend/api/axios";

export const unwrapBlogResponse = (response) => response.data?.data ?? response.data ?? {};

export const publicBlogService = {
    list: (params = {}) => api.get("/blog/posts", { params }),
    meta: () => api.get("/blog/meta"),
    post: (slug) => api.get(`/blog/posts/${encodeURIComponent(slug)}`),
    related: (slug) => api.get(`/blog/posts/${encodeURIComponent(slug)}/related`),
    comments: (slug) => api.get(`/blog/posts/${encodeURIComponent(slug)}/comments`),
    comment: (slug, payload) => api.post(`/blog/posts/${encodeURIComponent(slug)}/comments`, payload),
};
