import axios from "axios";

import { apiUrl } from "@/shared/utils/apiUrl";

import api from "@backend/api/axios";

const multipart = (payload) => {
    const form = new FormData();
    Object.entries(payload).forEach(([key, value]) => {
        if (value === null || value === undefined) return;
        if (Array.isArray(value)) value.forEach((item) => form.append(`${key}[]`, item));
        else if (typeof value === "boolean") form.append(key, value ? "1" : "0");
        else form.append(key, value);
    });
    return form;
};

export const unwrap = (response) => response.data?.data ?? response.data ?? {};

export const blogService = {
    posts: (params = {}) => api.get("/blog/posts", { params }),
    post: (id) => api.get(`/blog/posts/${id}`),
    createPost: (payload) => api.post("/blog/posts", multipart(payload)),
    updatePost: (id, payload) => { const form = multipart(payload); form.append("_method", "PUT"); return api.post(`/blog/posts/${id}`, form); },
    deletePost: (id) => api.delete(`/blog/posts/${id}`),
    restorePost: (id) => api.post(`/blog/posts/${id}/restore`),
    forceDeletePost: (id) => api.delete(`/blog/posts/${id}/force`),
    bulkPostAction: (action, ids) => api.post('/blog/posts/bulk-actions', {
        action,
        selection: { mode: 'ids', ids },
        values: {},
    }),
    stats: () => api.get("/blog/stats"),
    options: () => api.get("/blog/options"),
    authors: () => api.get("/blog/authors"),
    categories: (params = {}) => api.get("/blog/categories", { params }),
    createCategory: (payload) => api.post("/blog/categories", payload),
    updateCategory: (id, payload) => api.put(`/blog/categories/${id}`, payload),
    deleteCategory: (id) => api.delete(`/blog/categories/${id}`),
    comments: (params = {}) => api.get("/blog/comments", { params }),
    commentStats: () => api.get("/blog/comments/stats"),
    moderateComment: (id, status) => api.post(`/blog/comments/${id}/moderate`, { status }),
    bulkCommentAction: (action, ids, values = {}) => api.post('/blog/comments/bulk-actions', {
        action,
        selection: { mode: 'ids', ids },
        values,
    }),
    deleteComment: (id) => api.delete(`/blog/comments/${id}`),
    settings: () => api.get("/blog/settings"),
    updateSettings: (payload) => api.put("/blog/settings", payload),
    publicMeta: () => axios.get(apiUrl("/api/v1/blog/meta"), { headers: { Accept: "application/json" } }),
};
