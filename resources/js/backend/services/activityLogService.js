import api from "@backend/api/axios";

function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}

export const activityLogService = {
    async list(params = {}, config = {}) {
        const { data } = await api.get("/activity-logs", { ...config, params });
        return data;
    },

    async summary(config = {}) {
        const { data } = await api.get("/activity-logs/summary", config);
        return data.data;
    },

    async export(params = {}) {
        const response = await api.get("/activity-logs/export", { params, responseType: "blob" });
        const disposition = response.headers["content-disposition"] || "";
        const filename = disposition.match(/filename="?([^";]+)"?/i)?.[1] || "activity-logs.csv";
        downloadBlob(response.data, filename);
    },
};
