export function downloadCsvResponse(response, fallbackName) {
    const disposition = response.headers?.["content-disposition"] || "";
    const encodedName = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
    const plainName = disposition.match(/filename="?([^";]+)"?/i)?.[1];
    const filename = encodedName ? decodeURIComponent(encodedName) : (plainName || fallbackName);
    const blob = response.data instanceof globalThis.Blob
        ? response.data
        : new globalThis.Blob([response.data], { type: "text/csv;charset=utf-8" });
    const url = globalThis.URL.createObjectURL(blob);
    const link = globalThis.document.createElement("a");

    link.href = url;
    link.download = filename;
    globalThis.document.body.appendChild(link);
    link.click();
    link.remove();
    globalThis.setTimeout(() => globalThis.URL.revokeObjectURL(url), 1000);
}
