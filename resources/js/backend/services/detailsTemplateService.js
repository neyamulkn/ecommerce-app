import api from "@backend/api/axios";

const endpoint = (templateId) => `/builder-templates/${templateId}`;

const detailsTemplateService = {
    async list(params = {}) {
        const { signal, ...query } = params;
        const response = await api.get("/builder-templates", {
            params: query,
            signal,
        });

        return response.data?.data || { items: [], meta: {} };
    },

    async showByContext(context, { signal } = {}) {
        const response = await api.get(
            `/builder-templates/context/${encodeURIComponent(context)}`,
            { signal }
        );

        return response.data?.data;
    },

    edit(templateId, { locale, previewEntityId, signal } = {}) {
        return api.get(`${endpoint(templateId)}/edit`, {
            params: {
                locale,
                preview_entity_id: previewEntityId || undefined,
            },
            signal,
        });
    },

    save(templateId, payload) {
        return api.put(endpoint(templateId), payload);
    },
};

export default detailsTemplateService;
