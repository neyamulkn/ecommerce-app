import api from '@backend/api/axios';

const pageBuilderService = {
    edit(pageId, { locale, signal } = {}) {
        return api.get(`/page-builder/${pageId}/edit`, {
            params: { locale },
            signal,
        });
    },

    save(pageId, payload) {
        return api.put(`/page-builder/${pageId}`, payload);
    },
};

export default pageBuilderService;
