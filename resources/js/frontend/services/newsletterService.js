import api from '@frontend/api/axios';

export const subscribeToNewsletter = async (values) => {
    const response = await api.post('/newsletter/subscribe', values);
    if (response.data?.success !== true) throw new Error(response.data?.message || 'Unable to subscribe.');
    return response.data;
};
