const archiveExtensions = ["zip", "rar", "7z", "tar", "gz", "bz2"];
const documentExtensions = ["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "csv", "txt", "rtf"];

export const fileTypeOptions = {
    all: {
        label: "files",
        accept: "",
        settingsKey: null,
        maxSizeKey: null,
    },
    image: {
        label: "images",
        accept: "image/*",
        settingsKey: "allowed_image_types",
        maxSizeKey: "max_image_size",
    },
    svg: {
        label: "SVG files",
        accept: ".svg,image/svg+xml",
        settingsKey: "allowed_image_types",
        maxSizeKey: "max_image_size",
    },
    video: {
        label: "videos",
        accept: "video/*",
        settingsKey: "allowed_video_types",
        maxSizeKey: "max_video_size",
    },
    audio: {
        label: "audio files",
        accept: "audio/*",
        settingsKey: "allowed_audio_types",
        maxSizeKey: "max_audio_size",
    },
    document: {
        label: "documents",
        accept: ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.rtf,application/pdf,text/*",
        settingsKey: "allowed_document_types",
        maxSizeKey: "max_document_size",
    },
    archive: {
        label: "archives",
        accept: ".zip,.rar,.7z,.tar,.gz,.bz2,application/zip,application/x-rar-compressed,application/x-7z-compressed",
        settingsKey: "allowed_archive_types",
        maxSizeKey: "max_archive_size",
    },
};

const normalizeExtensions = (extensions = []) => (
    extensions
        .map((extension) => String(extension || "").toLowerCase().replace(/^\./, "").trim())
        .filter(Boolean)
);

export const getAllowedExtensionsForFileType = (mediaSettings = {}, fileType = "all") => {
    const config = fileTypeOptions[fileType] || fileTypeOptions.all;

    if (fileType === "all") {
        return [];
    }

    const configuredExtensions = normalizeExtensions(mediaSettings[config.settingsKey] || []);

    if (fileType === "svg") {
        return configuredExtensions.length ? configuredExtensions.filter((extension) => extension === "svg") : ["svg"];
    }

    return configuredExtensions;
};

export const getUploadAcceptForFileType = (mediaSettings = {}, fileType = "all") => {
    const allowedExtensions = getAllowedExtensionsForFileType(mediaSettings, fileType);

    if (allowedExtensions.length) {
        return allowedExtensions.map((extension) => `.${extension}`).join(",");
    }

    return (fileTypeOptions[fileType] || fileTypeOptions.all).accept;
};

export const getMaxUploadSizeForFileType = (mediaSettings = {}, fileType = "all") => {
    const config = fileTypeOptions[fileType] || fileTypeOptions.all;
    const typeMaxSize = config.maxSizeKey ? Number(mediaSettings[config.maxSizeKey] || 0) : 0;
    const globalMaxSize = Number(mediaSettings.max_upload_size || 25);

    return typeMaxSize > 0 ? typeMaxSize : globalMaxSize;
};

export const getUploadHelpText = (mediaSettings = {}, fileType = "all") => {
    const allowedExtensions = getAllowedExtensionsForFileType(mediaSettings, fileType);
    const typeLabel = (fileTypeOptions[fileType] || fileTypeOptions.all).label;
    const extensionText = allowedExtensions.length ? ` Supported: ${allowedExtensions.join(", ")}.` : "";

    if (fileType === "all") {
        return "Upload images, videos, audio, documents, and archives.";
    }

    const maxSize = getMaxUploadSizeForFileType(mediaSettings, fileType);

    return `Upload ${typeLabel}. ${extensionText} Max size: ${maxSize} MB.`;
};

export const getUploadTitleText = (mediaSettings = {}, fileType = "all") => {
    if (fileType !== "all") {
        return getUploadHelpText(mediaSettings, fileType);
    }

    const globalMaxSize = Number(mediaSettings.max_upload_size || 25);
    const typeMaxSizes = [
        ["Images", mediaSettings.max_image_size],
        ["Videos", mediaSettings.max_video_size],
        ["Audio", mediaSettings.max_audio_size],
        ["Documents", mediaSettings.max_document_size],
        ["Archives", mediaSettings.max_archive_size],
    ]
        .filter(([, size]) => Number(size || 0) > 0)
        .map(([label, size]) => `${label}: ${size} MB`);

    if (typeMaxSizes.length) {
        return `Max size by type: ${typeMaxSizes.join(", ")}. Other files: ${globalMaxSize} MB.`;
    }

    return `Max size: ${globalMaxSize} MB.`;
};

const getExtension = (file) => String(file?.name || "").split(".").pop().toLowerCase();

const detectUploadFileType = (file) => {
    const mimeType = String(file?.type || "").toLowerCase();
    const extension = getExtension(file);

    if (mimeType === "image/svg+xml" || extension === "svg") return "svg";
    if (mimeType.startsWith("image/")) return "image";
    if (mimeType.startsWith("video/")) return "video";
    if (mimeType.startsWith("audio/")) return "audio";
    if (archiveExtensions.includes(extension) || mimeType.includes("zip") || mimeType.includes("compressed") || mimeType.includes("archive")) return "archive";
    if (mimeType.startsWith("text/") || mimeType.includes("pdf") || mimeType.includes("document") || documentExtensions.includes(extension)) return "document";

    return "all";
};

const fileMatchesType = (file, fileType = "all") => {
    const mimeType = String(file?.type || "").toLowerCase();
    const extension = getExtension(file);

    if (fileType === "all") return true;
    if (fileType === "image") return mimeType.startsWith("image/") || ["jpg", "jpeg", "png", "gif", "webp", "svg", "bmp", "tiff"].includes(extension);
    if (fileType === "svg") return mimeType === "image/svg+xml" || extension === "svg";
    if (fileType === "video") return mimeType.startsWith("video/");
    if (fileType === "audio") return mimeType.startsWith("audio/");
    if (fileType === "archive") return archiveExtensions.includes(extension) || mimeType.includes("zip") || mimeType.includes("compressed") || mimeType.includes("archive");
    if (fileType === "document") {
        return !archiveExtensions.includes(extension)
            && (mimeType.startsWith("text/") || mimeType.includes("pdf") || mimeType.includes("document") || documentExtensions.includes(extension));
    }

    return true;
};

export const validateUploadFile = (file, fileType = "all", mediaSettings = {}) => {
    const extension = getExtension(file);
    const effectiveFileType = fileType === "all" ? detectUploadFileType(file) : fileType;
    const maxSizeMb = getMaxUploadSizeForFileType(mediaSettings, effectiveFileType);
    const maxSizeBytes = maxSizeMb * 1024 * 1024;
    const allowedExtensions = getAllowedExtensionsForFileType(mediaSettings, effectiveFileType);

    if (!fileMatchesType(file, fileType)) {
        return `${file.name}: Please upload ${fileTypeOptions[fileType]?.label || "supported files"} only`;
    }

    if (allowedExtensions.length && !allowedExtensions.includes(extension)) {
        return `${file.name}: Unsupported file type. Allowed: ${allowedExtensions.join(", ")}`;
    }

    if (file.size > maxSizeBytes) {
        return `${file.name}: File exceeds max size of ${maxSizeMb} MB`;
    }

    return null;
};
