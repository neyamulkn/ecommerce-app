import {
    Check,
    ChevronDown,
    Eye,
    EyeOff,
    FolderTree,
    HardDrive,
    Image,
    Link2,
    Settings,
    Upload,
    X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import CommonButton from "@/backend/components/button/Button";

import api from "@backend/api/axios";
import useCan from "@backend/hooks/useCan";
import { toastNotify } from "@backend/utils/toast";

import { SettingsTabs, SettingsTabsContent } from "../components";

const defaultSettings = {
    disk: "public",
    storage: {
        public: {
            root: "app/public",
            url: "/storage",
            visibility: "public",
        },
        local: {
            root: "app/private",
            url: "/private-media",
        },
        s3: {
            provider: "aws",
            key: "",
            secret: "",
            region: "us-east-1",
            bucket: "",
            url: "",
            endpoint: "",
            use_path_style_endpoint: false,
        },
    },
    optimization: {
        enabled: true,
        convert_to_webp: true,
        quality: 75,
        resize_large: true,
        generate_thumbnail: true,
    },
    resize: {
        enabled: true,
        sizes: {
            large: 2000,
            medium: 1000,
            small: 500,
            thumbnail: 300,
        },
        thumb_height: 300,
        keep_aspect_ratio: true,
        prevent_upsize: true,
    },
    upload: {
        max_upload_size: 25,
        max_image_size: null,
        max_video_size: null,
        max_audio_size: null,
        max_document_size: null,
        max_archive_size: null,
        allowed_image_types: [],
        allowed_video_types: [],
        allowed_audio_types: [],
        allowed_document_types: [],
        allowed_archive_types: [],
    },
    watermark: {
        enabled: false,
        image: null,
        position: "bottom-right",
        opacity: 50,
        size_percentage: 20,
    },
    folder_structure: "year_month",
};

const extensionGroups = [
    {
        label: "Allowed Image Types",
        path: "upload.allowed_image_types",
        options: ["jpg", "jpeg", "png", "webp", "gif", "svg", "avif"],
    },
    {
        label: "Allowed Video Types",
        path: "upload.allowed_video_types",
        options: ["mp4", "webm", "mov", "avi", "mkv", "m4v"],
    },
    {
        label: "Allowed Audio Types",
        path: "upload.allowed_audio_types",
        options: ["mp3", "wav", "ogg", "m4a", "aac"],
    },
    {
        label: "Allowed Document Types",
        path: "upload.allowed_document_types",
        options: ["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "csv", "rtf"],
    },
    {
        label: "Allowed Archive Types",
        path: "upload.allowed_archive_types",
        options: ["zip", "rar", "7z", "tar", "gz", "bz2"],
    },
];

const mergeSettings = (defaults, incoming) => ({
    ...defaults,
    ...incoming,
    storage: {
        ...defaults.storage,
        ...(incoming?.storage || {}),
        public: {
            ...defaults.storage.public,
            ...(incoming?.storage?.public || {}),
        },
        local: {
            ...defaults.storage.local,
            ...(incoming?.storage?.local || {}),
        },
        s3: {
            ...defaults.storage.s3,
            ...(incoming?.storage?.s3 || {}),
        },
    },
    optimization: {
        ...defaults.optimization,
        ...(incoming?.optimization || {}),
    },
    resize: {
        ...defaults.resize,
        ...(incoming?.resize || {}),
        sizes: {
            ...defaults.resize.sizes,
            ...(incoming?.resize?.sizes || {}),
        },
    },
    upload: {
        ...defaults.upload,
        ...(incoming?.upload || {}),
    },
    watermark: {
        ...defaults.watermark,
        ...(incoming?.watermark || {}),
    },
});

const panelClass = "rounded-lg border border-cGray200 bg-white p-5 shadow-sm";
const sectionTitleClass = "mb-4 text-base font-semibold text-cPageTitle";
const labelClass = "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-cGray500";
const inputClass =
    "h-11 w-full rounded-lg border border-cGray200 bg-white px-3 text-sm text-cPageTitle outline-none transition focus:border-cPrimary500 focus:ring-3 focus:ring-cPrimary100";
const selectClass = inputClass;
const checkboxClass = "h-4 w-4 rounded border-cGray300 text-cPrimary600 focus:ring-cPrimary200";
const switchRowClass =
    "flex min-h-12 items-center gap-3 rounded-lg border border-cGray200 bg-cGray50 px-4 py-3";
const secondaryButtonClass =
    "inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-cGray200 bg-white px-4 text-sm font-medium text-cPageTitle transition hover:border-cPrimary300 hover:bg-cPrimary50 disabled:cursor-not-allowed disabled:opacity-60";
const extensionChipClass =
    "inline-flex h-8 items-center gap-2 rounded-lg border border-cPrimary200 bg-white px-3 text-xs font-semibold uppercase text-cPrimary700";

const cloneSettings = (value) => JSON.parse(JSON.stringify(value));
const serializeSettings = (value) => JSON.stringify(value || {});

const mediaTabItems = [
    { value: "storage", label: "Storage Disk", icon: HardDrive, description: "Disk & driver" },
    { value: "optimization", label: "Optimization", icon: Image, description: "WebP & resize" },
    { value: "upload", label: "Upload", icon: Upload, description: "Limits & types" },
    { value: "watermark", label: "Watermark", icon: Settings, description: "Brand overlay" },
    { value: "folders", label: "Folders", icon: FolderTree, description: "Organization" },
];

export default function MediaSetting() {
    const can = useCan();
    const canManage = can("settings-edit");
    const [settings, setSettings] = useState(null);
    const [originalSettings, setOriginalSettings] = useState(null);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [testingConnection, setTestingConnection] = useState(false);
    const [creatingStorageLink, setCreatingStorageLink] = useState(false);
    const [storageLinkResult, setStorageLinkResult] = useState(null);
    const [testResult, setTestResult] = useState(null);
    const [showS3Secret, setShowS3Secret] = useState(false);
    const [openExtensionDropdown, setOpenExtensionDropdown] = useState(null);
    const [extensionSearches, setExtensionSearches] = useState({});
    const fileInputRef = useRef(null);

    useEffect(() => {
        fetchSettings();
    }, []);

    const fetchSettings = async () => {
        setLoading(true);
        try {
            const response = await api.get("/media/settings");
            const mergedSettings = mergeSettings(defaultSettings, response.data);
            setSettings(mergedSettings);
            setOriginalSettings(cloneSettings(mergedSettings));
        } catch (error) {
            console.error("Failed to fetch media settings:", error);
            toastNotify.error(error.response?.data?.message || "Failed to load media settings.");
        } finally {
            setLoading(false);
        }
    };

    const updateSetting = (path, value) => {
        const keys = path.split(".");
        setSettings((prev) => {
            if (!prev) return prev;

            const newSettings = cloneSettings(prev);
            let current = newSettings;
            for (let i = 0; i < keys.length - 1; i++) {
                if (!current[keys[i]]) current[keys[i]] = {};
                current = current[keys[i]];
            }
            current[keys[keys.length - 1]] = value;
            return newSettings;
        });
    };

    const removeExtension = (path, extension) => {
        const currentValues = getSettingValue(path) || [];
        updateSetting(
            path,
            currentValues.filter((value) => value !== extension)
        );
    };

    const toggleExtension = (path, extension) => {
        const currentValues = getSettingValue(path) || [];
        const nextValues = currentValues.includes(extension)
            ? currentValues.filter((value) => value !== extension)
            : [...currentValues, extension];

        updateSetting(path, nextValues);
    };

    const handleFileUpload = async (event) => {
        const file = event.target.files[0];
        if (!file) return;

        // Validate file type
        const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
        if (!allowedTypes.includes(file.type)) {
            toastNotify.error("Please select a valid image file (JPEG, PNG, WebP, or GIF).");
            return;
        }

        // Validate file size (5MB limit)
        if (file.size > 5 * 1024 * 1024) {
            toastNotify.error("File size must be less than 5MB.");
            return;
        }

        setUploading(true);
        const formData = new FormData();
        formData.append("file", file);

        try {
            const response = await api.post("/upload/images", formData, {
                headers: {
                    "Content-Type": "multipart/form-data",
                },
            });

            updateSetting("watermark.image", response.data.url);
            toastNotify.success("Watermark image uploaded successfully.");
        } catch (error) {
            console.error("Failed to upload image:", error);
            toastNotify.error(
                error.response?.data?.message || "Failed to upload image. Please try again."
            );
        } finally {
            setUploading(false);
            // Clear the file input
            if (fileInputRef.current) {
                fileInputRef.current.value = "";
            }
        }
    };

    const removeWatermarkImage = () => {
        updateSetting("watermark.image", null);
    };

    const generatePreviewSizes = () => {
        if (!settings?.resize?.enabled) return [];

        const sizes = settings.resize.sizes;
        return [
            { name: "Large", width: sizes.large, height: Math.round(sizes.large * 0.75) },
            { name: "Medium", width: sizes.medium, height: Math.round(sizes.medium * 0.75) },
            { name: "Small", width: sizes.small, height: Math.round(sizes.small * 0.75) },
            { name: "Thumbnail", width: sizes.thumbnail, height: settings.resize.thumb_height },
        ];
    };

    const updateOptionalNumberSetting = (path, value) => {
        updateSetting(path, value === "" ? null : parseInt(value, 10));
    };

    const uploadSizeFields = [
        {
            label: "Image Max Size (MB)",
            path: "upload.max_image_size",
            placeholder: "Use global size",
        },
        {
            label: "Video Max Size (MB)",
            path: "upload.max_video_size",
            placeholder: "Use global size",
        },
        {
            label: "Audio Max Size (MB)",
            path: "upload.max_audio_size",
            placeholder: "Use global size",
        },
        {
            label: "Document Max Size (MB)",
            path: "upload.max_document_size",
            placeholder: "Use global size",
        },
        {
            label: "Archive Max Size (MB)",
            path: "upload.max_archive_size",
            placeholder: "Use global size",
        },
    ];

    const getSettingValue = (path) =>
        path.split(".").reduce((current, key) => current?.[key], settings);

    const isDirty = useMemo(() => {
        if (!settings || !originalSettings) return false;

        return serializeSettings(settings) !== serializeSettings(originalSettings);
    }, [settings, originalSettings]);

    const renderExtensionSelector = ({ label, path, options }) => {
        const selectedExtensions = getSettingValue(path) || [];
        const searchValue = extensionSearches[path] || "";
        const filteredOptions = options.filter((extension) =>
            extension.toLowerCase().includes(searchValue.toLowerCase())
        );
        const isDropdownOpen = openExtensionDropdown === path;

        return (
            <div className="rounded-lg border border-cGray200 bg-cGray50 p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <label className={labelClass}>{label}</label>
                    <span className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-cGray500">
                        {selectedExtensions.length} selected
                    </span>
                </div>

                <div className="flex flex-wrap gap-2">
                    {selectedExtensions.map((extension) => (
                        <span key={extension} className={extensionChipClass}>
                            .{extension}
                            <button
                                type="button"
                                onClick={() => removeExtension(path, extension)}
                                className="text-cGray400 transition hover:text-red-600"
                                aria-label={`Remove ${extension}`}
                            >
                                x
                            </button>
                        </span>
                    ))}
                </div>

                {selectedExtensions.length === 0 && (
                    <p className="mt-3 text-xs text-cGray400">
                        No extensions selected. Files in this group will be blocked unless another
                        rule allows them.
                    </p>
                )}

                <div
                    className="relative mt-4"
                    onBlur={(event) => {
                        if (!event.currentTarget.contains(event.relatedTarget)) {
                            setOpenExtensionDropdown(null);
                        }
                    }}
                >
                    <button
                        type="button"
                        onClick={() => setOpenExtensionDropdown(isDropdownOpen ? null : path)}
                        className="flex h-11 w-full items-center justify-between rounded-lg border border-cGray200 bg-white px-3 text-left text-sm text-cPageTitle outline-none transition hover:border-cPrimary300 focus:border-cPrimary500 focus:ring-3 focus:ring-cPrimary100"
                    >
                        <span className="truncate">
                            {selectedExtensions.length > 0
                                ? `${selectedExtensions.length} extension${selectedExtensions.length > 1 ? "s" : ""} selected`
                                : "Select extensions"}
                        </span>
                        <ChevronDown
                            className={`h-4 w-4 text-cGray400 transition ${isDropdownOpen ? "rotate-180" : ""}`}
                        />
                    </button>

                    {isDropdownOpen && (
                        <div className="absolute left-0 top-full z-30 mt-1 w-full overflow-hidden rounded-lg border border-cGray200 bg-white shadow-lg">
                            <div className="border-b border-cGray100 p-2">
                                <input
                                    type="text"
                                    value={searchValue}
                                    onChange={(event) =>
                                        setExtensionSearches((current) => ({
                                            ...current,
                                            [path]: event.target.value,
                                        }))
                                    }
                                    className="h-9 w-full rounded-md border border-cGray200 px-2 text-sm text-cPageTitle outline-none transition focus:border-cPrimary500 focus:ring-2 focus:ring-cPrimary100"
                                    placeholder="Search extension"
                                />
                            </div>
                            <div className="max-h-56 overflow-y-auto py-1">
                                {filteredOptions.map((extension) => {
                                    const isSelected = selectedExtensions.includes(extension);

                                    return (
                                        <button
                                            key={extension}
                                            type="button"
                                            onMouseDown={(event) => event.preventDefault()}
                                            onClick={() => toggleExtension(path, extension)}
                                            className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm text-cPageTitle transition hover:bg-cPrimary50"
                                        >
                                            <span>.{extension}</span>
                                            {isSelected && (
                                                <Check className="h-4 w-4 text-cPrimary600" />
                                            )}
                                        </button>
                                    );
                                })}

                                {filteredOptions.length === 0 && (
                                    <p className="px-3 py-3 text-sm text-cGray400">
                                        No extension found.
                                    </p>
                                )}
                            </div>
                        </div>
                    )}
                </div>
                <p className="mt-2 text-xs text-cGray400">
                    Open the list and tick all extensions allowed for this media type.
                </p>
            </div>
        );
    };

    const handleSave = useCallback(async () => {
        if (!settings) return;

        if (!isDirty) {
            toastNotify.info("No media setting changes to save.");
            return;
        }

        setSaving(true);
        try {
            const response = await api.put("/media/settings", settings);
            const savedSettings = cloneSettings(settings);
            setSettings(savedSettings);
            setOriginalSettings(cloneSettings(savedSettings));
            toastNotify.success(response.data?.message || "Media settings saved successfully.");
        } catch (error) {
            console.error("Failed to save media settings:", error);
            toastNotify.error(error.response?.data?.message || "Failed to save media settings.");
        } finally {
            setSaving(false);
        }
    }, [settings, isDirty]);

    const handleTestConnection = async () => {
        setTestingConnection(true);
        setTestResult(null);

        try {
            const response = await api.post("/media/settings/test", {
                disk: settings.disk,
            });

            setTestResult({
                type: "success",
                message: response.data.message || "Storage connection looks good.",
            });
        } catch (error) {
            const errorMessage =
                error?.response?.data?.error ||
                error?.response?.data?.message ||
                error?.response?.data?.errors?.disk?.[0] ||
                "Storage connection test failed.";

            setTestResult({
                type: "error",
                message: errorMessage,
            });
        } finally {
            setTestingConnection(false);
        }
    };

    const handleCreateStorageLink = async () => {
        setCreatingStorageLink(true);
        setStorageLinkResult(null);

        try {
            const response = await api.post("/media/settings/storage-link");
            const message = response.data?.message || "Public storage link created successfully.";

            setStorageLinkResult({ type: "success", message });
            toastNotify.success(message);
        } catch (error) {
            const message =
                error?.response?.data?.message || "Unable to create the public storage link.";

            setStorageLinkResult({ type: "error", message });
            toastNotify.error(message);
        } finally {
            setCreatingStorageLink(false);
        }
    };

    const applyS3ProviderPreset = (provider) => {
        const presets = {
            aws: {
                endpoint: "",
                url: "",
                use_path_style_endpoint: false,
            },
            wasabi: {
                endpoint: "https://s3.wasabisys.com",
                url: "",
                use_path_style_endpoint: false,
            },
            cloudflare_r2: {
                endpoint: "",
                url: "",
                use_path_style_endpoint: true,
            },
            digitalocean_spaces: {
                endpoint: "",
                url: "",
                use_path_style_endpoint: false,
            },
            backblaze_b2: {
                endpoint: "",
                url: "",
                use_path_style_endpoint: true,
            },
            minio: {
                endpoint: "http://127.0.0.1:9000",
                url: "http://127.0.0.1:9000",
                use_path_style_endpoint: true,
            },
            custom: {
                endpoint: settings.storage.s3.endpoint || "",
                url: settings.storage.s3.url || "",
                use_path_style_endpoint: settings.storage.s3.use_path_style_endpoint || false,
            },
        };

        const preset = presets[provider] || presets.custom;
        updateSetting("storage.s3.provider", provider);
        updateSetting("storage.s3.endpoint", preset.endpoint);
        updateSetting("storage.s3.url", preset.url);
        updateSetting("storage.s3.use_path_style_endpoint", preset.use_path_style_endpoint);
    };

    const buildProviderEndpoint = (provider, region) => {
        const normalizedRegion = (region || "").trim();

        switch (provider) {
            case "aws":
                return normalizedRegion ? `https://s3.${normalizedRegion}.amazonaws.com` : "";
            case "wasabi":
                return normalizedRegion
                    ? `https://s3.${normalizedRegion}.wasabisys.com`
                    : "https://s3.wasabisys.com";
            case "digitalocean_spaces":
                return normalizedRegion ? `https://${normalizedRegion}.digitaloceanspaces.com` : "";
            case "backblaze_b2":
                return normalizedRegion ? `https://s3.${normalizedRegion}.backblazeb2.com` : "";
            case "minio":
                return "http://127.0.0.1:9000";
            default:
                return "";
        }
    };

    const buildProviderUrl = (provider, region, bucket) => {
        const normalizedRegion = (region || "").trim();
        const normalizedBucket = (bucket || "").trim();

        switch (provider) {
            case "aws":
                return normalizedBucket && normalizedRegion
                    ? `https://${normalizedBucket}.s3.${normalizedRegion}.amazonaws.com`
                    : "";
            case "wasabi":
                return normalizedBucket && normalizedRegion
                    ? `https://${normalizedBucket}.s3.${normalizedRegion}.wasabisys.com`
                    : "";
            case "digitalocean_spaces":
                return normalizedBucket && normalizedRegion
                    ? `https://${normalizedBucket}.${normalizedRegion}.digitaloceanspaces.com`
                    : "";
            case "backblaze_b2":
                return normalizedBucket
                    ? `https://f000.backblazeb2.com/file/${normalizedBucket}`
                    : "";
            case "minio":
                return normalizedBucket
                    ? `http://127.0.0.1:9000/${normalizedBucket}`
                    : "http://127.0.0.1:9000";
            default:
                return "";
        }
    };

    const autofillS3ProviderFields = (
        provider,
        nextRegion = settings.storage.s3.region,
        nextBucket = settings.storage.s3.bucket,
        options = {}
    ) => {
        const { force = false } = options;
        const endpoint = buildProviderEndpoint(provider, nextRegion);
        const url = buildProviderUrl(provider, nextRegion, nextBucket);

        if (force || !settings.storage.s3.endpoint) {
            updateSetting("storage.s3.endpoint", endpoint);
        }

        if (force || !settings.storage.s3.url) {
            updateSetting("storage.s3.url", url);
        }
    };

    const handleS3RegionChange = (value) => {
        updateSetting("storage.s3.region", value);
        autofillS3ProviderFields(settings.storage.s3.provider, value, settings.storage.s3.bucket);
    };

    const handleS3BucketChange = (value) => {
        updateSetting("storage.s3.bucket", value);
        autofillS3ProviderFields(settings.storage.s3.provider, settings.storage.s3.region, value);
    };

    const getS3ProviderMeta = () => {
        const provider = settings.storage.s3.provider;

        const meta = {
            aws: {
                endpointPlaceholder: "https://s3.us-east-1.amazonaws.com",
                urlPlaceholder: "https://my-bucket.s3.amazonaws.com",
                bucketPlaceholder: "my-bucket-name",
                regionPlaceholder: "us-east-1",
                help: "AWS S3 usually works with region and bucket only. Custom endpoint is optional unless you need a special S3 hostname.",
            },
            wasabi: {
                endpointPlaceholder: "https://s3.us-east-1.wasabisys.com",
                urlPlaceholder: "https://s3.us-east-1.wasabisys.com/my-bucket-name",
                bucketPlaceholder: "my-wasabi-bucket",
                regionPlaceholder: "us-east-1",
                help: "Wasabi is S3-compatible. Use your Wasabi region endpoint, for example us-east-1, eu-central-1, or ap-southeast-1.",
            },
            cloudflare_r2: {
                endpointPlaceholder: "https://<account-id>.r2.cloudflarestorage.com",
                urlPlaceholder: "https://pub-<hash>.r2.dev",
                bucketPlaceholder: "my-r2-bucket",
                regionPlaceholder: "auto",
                help: "Cloudflare R2 uses an account-specific endpoint and often uses region value auto. Public URL can be your r2.dev URL or custom domain.",
            },
            digitalocean_spaces: {
                endpointPlaceholder: "https://nyc3.digitaloceanspaces.com",
                urlPlaceholder: "https://my-space.nyc3.digitaloceanspaces.com",
                bucketPlaceholder: "my-space",
                regionPlaceholder: "nyc3",
                help: "DigitalOcean Spaces uses the region slug as the region, such as nyc3, sfo3, or sgp1.",
            },
            backblaze_b2: {
                endpointPlaceholder: "https://s3.us-west-004.backblazeb2.com",
                urlPlaceholder: "https://f000.backblazeb2.com/file/my-bucket",
                bucketPlaceholder: "my-b2-bucket",
                regionPlaceholder: "us-west-004",
                help: "Backblaze B2 S3 requires the S3 endpoint for your region. Path-style access is commonly needed.",
            },
            minio: {
                endpointPlaceholder: "http://127.0.0.1:9000",
                urlPlaceholder: "http://127.0.0.1:9000/my-bucket",
                bucketPlaceholder: "my-minio-bucket",
                regionPlaceholder: "us-east-1",
                help: "MinIO usually needs a custom endpoint and path-style access enabled. Use your server URL and bucket name.",
            },
            custom: {
                endpointPlaceholder: "https://storage.example.com",
                urlPlaceholder: "https://cdn.example.com",
                bucketPlaceholder: "my-bucket",
                regionPlaceholder: "us-east-1",
                help: "Use this for any other S3-compatible provider. Fill in the provider's endpoint, region, bucket, and access keys.",
            },
        };

        return meta[provider] || meta.custom;
    };

    const renderStorageSettings = () => {
        if (settings.disk === "s3") {
            const providerMeta = getS3ProviderMeta();

            return (
                <div className={panelClass}>
                    <h3 className={sectionTitleClass}>S3 Storage Settings</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className={labelClass}>Provider</label>
                            <select
                                value={settings.storage.s3.provider}
                                onChange={(e) => {
                                    const provider = e.target.value;
                                    applyS3ProviderPreset(provider);
                                    autofillS3ProviderFields(
                                        provider,
                                        settings.storage.s3.region,
                                        settings.storage.s3.bucket,
                                        { force: true }
                                    );
                                }}
                                className={inputClass}
                            >
                                <option value="aws">AWS S3</option>
                                <option value="wasabi">Wasabi</option>
                                <option value="cloudflare_r2">Cloudflare R2</option>
                                <option value="digitalocean_spaces">DigitalOcean Spaces</option>
                                <option value="backblaze_b2">Backblaze B2 S3</option>
                                <option value="minio">MinIO</option>
                                <option value="custom">Custom S3-Compatible</option>
                            </select>
                        </div>
                        <div className="flex items-end">
                            <label className="flex items-center gap-2 text-sm font-medium">
                                <input
                                    type="checkbox"
                                    checked={settings.storage.s3.use_path_style_endpoint}
                                    onChange={(e) =>
                                        updateSetting(
                                            "storage.s3.use_path_style_endpoint",
                                            e.target.checked
                                        )
                                    }
                                    className={checkboxClass}
                                />
                                Use path-style endpoint
                            </label>
                        </div>
                        <div>
                            <label className={labelClass}>Access Key ID</label>
                            <input
                                type="text"
                                value={settings.storage.s3.key}
                                onChange={(e) => updateSetting("storage.s3.key", e.target.value)}
                                placeholder="AKIAIOSFODNN7EXAMPLE"
                                className={selectClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Secret Access Key</label>
                            <div className="relative">
                                <input
                                    type={showS3Secret ? "text" : "password"}
                                    value={settings.storage.s3.secret}
                                    onChange={(e) =>
                                        updateSetting("storage.s3.secret", e.target.value)
                                    }
                                    placeholder="wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY"
                                    className={`${inputClass} pr-11`}
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowS3Secret((prev) => !prev)}
                                    className="absolute inset-y-0 right-0 flex items-center px-3 text-gray-500 hover:text-gray-700"
                                    aria-label={
                                        showS3Secret
                                            ? "Hide AWS secret access key"
                                            : "Show AWS secret access key"
                                    }
                                >
                                    {showS3Secret ? (
                                        <EyeOff className="h-4 w-4" />
                                    ) : (
                                        <Eye className="h-4 w-4" />
                                    )}
                                </button>
                            </div>
                        </div>
                        <div>
                            <label className={labelClass}>Default Region</label>
                            <input
                                type="text"
                                value={settings.storage.s3.region}
                                onChange={(e) => handleS3RegionChange(e.target.value)}
                                placeholder={providerMeta.regionPlaceholder}
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Bucket</label>
                            <input
                                type="text"
                                value={settings.storage.s3.bucket}
                                onChange={(e) => handleS3BucketChange(e.target.value)}
                                placeholder={providerMeta.bucketPlaceholder}
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Custom URL</label>
                            <input
                                type="text"
                                value={settings.storage.s3.url}
                                onChange={(e) => updateSetting("storage.s3.url", e.target.value)}
                                placeholder={providerMeta.urlPlaceholder}
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Endpoint</label>
                            <input
                                type="text"
                                value={settings.storage.s3.endpoint}
                                onChange={(e) =>
                                    updateSetting("storage.s3.endpoint", e.target.value)
                                }
                                placeholder={providerMeta.endpointPlaceholder}
                                className={inputClass}
                            />
                        </div>
                    </div>
                    <p className="mt-3 text-xs text-gray-500">{providerMeta.help}</p>
                    <p className="mt-2 text-xs text-gray-500">
                        Works with AWS S3, Wasabi, R2, MinIO, and other S3-compatible storage
                        providers.
                    </p>
                    <button
                        type="button"
                        onClick={() =>
                            autofillS3ProviderFields(
                                settings.storage.s3.provider,
                                settings.storage.s3.region,
                                settings.storage.s3.bucket,
                                { force: true }
                            )
                        }
                        className={`${secondaryButtonClass} mt-3`}
                    >
                        Auto-fill Endpoint and URL
                    </button>
                </div>
            );
        }

        if (settings.disk === "local") {
            return (
                <div className={panelClass}>
                    <h3 className={sectionTitleClass}>Local Storage Settings</h3>
                    <div className="rounded-md border border-gray-200 bg-gray-50 p-4 text-sm text-gray-700">
                        <p>
                            <strong>Storage Root:</strong> <code>storage/app/private</code>
                        </p>
                        <p className="mt-2">
                            <strong>Access URL:</strong> <code>/private-media/...</code>
                        </p>
                        <p className="mt-2 text-xs text-gray-500">
                            Local storage uses Laravel-safe defaults automatically. These paths are
                            fixed to keep file serving reliable.
                        </p>
                    </div>
                </div>
            );
        }

        return (
            <div className={panelClass}>
                <h3 className={sectionTitleClass}>Public Storage Settings</h3>
                <div className="rounded-md border border-gray-200 bg-gray-50 p-4 text-sm text-gray-700">
                    <p>
                        <strong>Storage Root:</strong> <code>storage/app/public</code>
                    </p>
                    <p className="mt-2">
                        <strong>Access URL:</strong> <code>/storage/...</code>
                    </p>
                    <p className="mt-2 text-xs text-gray-500">
                        Public storage uses Laravel's standard storage link setup automatically.
                        Keeping this fixed avoids broken URLs and mismatched file paths.
                    </p>
                </div>
                {canManage && (
                    <div className="mt-4 flex flex-wrap items-center gap-3">
                        <button
                            type="button"
                            onClick={handleCreateStorageLink}
                            disabled={creatingStorageLink}
                            className={secondaryButtonClass}
                            title="Create the public/storage link or verify an existing link"
                        >
                            <Link2 className="h-4 w-4" />
                            {creatingStorageLink
                                ? "Creating Link..."
                                : "Create / Check Storage Link"}
                        </button>
                        {storageLinkResult && (
                            <p
                                className={`text-sm ${storageLinkResult.type === "success" ? "text-green-600" : "text-red-600"}`}
                            >
                                {storageLinkResult.message}
                            </p>
                        )}
                    </div>
                )}
            </div>
        );
    };

    return (
        <div className="space-y-6">
            {!settings ? (
                <div className="flex justify-center items-center h-64">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
                </div>
            ) : (
                <SettingsTabs items={mediaTabItems} defaultValue="storage">
                    <SettingsTabsContent value="storage">
                        {/* Disk Settings */}
                        <div className={panelClass}>
                            <h3 className={sectionTitleClass}>Storage Disk</h3>
                            <div className="space-y-2">
                                <label className={labelClass}>Default Disk</label>
                                <select
                                    value={settings.disk}
                                    onChange={(e) => updateSetting("disk", e.target.value)}
                                    className={selectClass}
                                >
                                    <option value="public">Local public storage</option>
                                    <option value="s3">S3 / S3-compatible storage</option>
                                </select>
                            </div>
                            <div className="mt-4 flex flex-wrap items-center gap-3">
                                <button
                                    type="button"
                                    onClick={handleTestConnection}
                                    disabled={testingConnection}
                                    className={secondaryButtonClass}
                                >
                                    {testingConnection ? "Testing..." : "Test Connection"}
                                </button>
                                {testResult && (
                                    <p
                                        className={`text-sm ${testResult.type === "success" ? "text-green-600" : "text-red-600"}`}
                                    >
                                        {testResult.message}
                                    </p>
                                )}
                            </div>
                        </div>

                        {renderStorageSettings()}
                    </SettingsTabsContent>

                    <SettingsTabsContent value="optimization">
                        {/* Optimization Settings */}
                        <div className={panelClass}>
                            <h3 className={sectionTitleClass}>Image Optimization</h3>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className={switchRowClass}>
                                    <input
                                        type="checkbox"
                                        checked={settings.optimization.enabled}
                                        onChange={(e) =>
                                            updateSetting("optimization.enabled", e.target.checked)
                                        }
                                        className={checkboxClass}
                                    />
                                    <label className="text-sm font-medium">
                                        Enable Optimization
                                    </label>
                                </div>
                                <div className={switchRowClass}>
                                    <input
                                        type="checkbox"
                                        checked={settings.optimization.convert_to_webp}
                                        onChange={(e) =>
                                            updateSetting(
                                                "optimization.convert_to_webp",
                                                e.target.checked
                                            )
                                        }
                                        className={checkboxClass}
                                    />
                                    <label className="text-sm font-medium">Convert to WebP</label>
                                </div>
                                <div className={switchRowClass}>
                                    <input
                                        type="checkbox"
                                        checked={settings.optimization.resize_large}
                                        onChange={(e) =>
                                            updateSetting(
                                                "optimization.resize_large",
                                                e.target.checked
                                            )
                                        }
                                        className={checkboxClass}
                                    />
                                    <label className="text-sm font-medium">
                                        Resize Large Images
                                    </label>
                                </div>
                                <div className={switchRowClass}>
                                    <input
                                        type="checkbox"
                                        checked={settings.optimization.generate_thumbnail}
                                        onChange={(e) =>
                                            updateSetting(
                                                "optimization.generate_thumbnail",
                                                e.target.checked
                                            )
                                        }
                                        className={checkboxClass}
                                    />
                                    <label className="text-sm font-medium">
                                        Generate Thumbnails
                                    </label>
                                </div>
                                <div>
                                    <label className={labelClass}>Quality (%)</label>
                                    <input
                                        type="number"
                                        min="1"
                                        max="100"
                                        value={settings.optimization.quality}
                                        onChange={(e) =>
                                            updateSetting(
                                                "optimization.quality",
                                                parseInt(e.target.value)
                                            )
                                        }
                                        className={inputClass}
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Resize Settings */}
                        <div className={panelClass}>
                            <h3 className={sectionTitleClass}>Image Resizing</h3>
                            <div className="space-y-4">
                                <div className={switchRowClass}>
                                    <input
                                        type="checkbox"
                                        checked={settings.resize.enabled}
                                        onChange={(e) =>
                                            updateSetting("resize.enabled", e.target.checked)
                                        }
                                        className={checkboxClass}
                                    />
                                    <label className="text-sm font-medium">Enable Resizing</label>
                                </div>
                                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                    <div>
                                        <label className={labelClass}>Large (px)</label>
                                        <input
                                            type="number"
                                            value={settings.resize.sizes.large}
                                            onChange={(e) =>
                                                updateSetting(
                                                    "resize.sizes.large",
                                                    parseInt(e.target.value)
                                                )
                                            }
                                            className={selectClass}
                                        />
                                    </div>
                                    <div>
                                        <label className={labelClass}>Medium (px)</label>
                                        <input
                                            type="number"
                                            value={settings.resize.sizes.medium}
                                            onChange={(e) =>
                                                updateSetting(
                                                    "resize.sizes.medium",
                                                    parseInt(e.target.value)
                                                )
                                            }
                                            className={inputClass}
                                        />
                                    </div>
                                    <div>
                                        <label className={labelClass}>Small (px)</label>
                                        <input
                                            type="number"
                                            value={settings.resize.sizes.small}
                                            onChange={(e) =>
                                                updateSetting(
                                                    "resize.sizes.small",
                                                    parseInt(e.target.value)
                                                )
                                            }
                                            className={inputClass}
                                        />
                                    </div>
                                    <div>
                                        <label className={labelClass}>Thumbnail (px)</label>
                                        <input
                                            type="number"
                                            value={settings.resize.sizes.thumbnail}
                                            onChange={(e) =>
                                                updateSetting(
                                                    "resize.sizes.thumbnail",
                                                    parseInt(e.target.value)
                                                )
                                            }
                                            className={inputClass}
                                        />
                                    </div>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                    <div>
                                        <label className={labelClass}>Thumbnail Height (px)</label>
                                        <input
                                            type="number"
                                            value={settings.resize.thumb_height}
                                            onChange={(e) =>
                                                updateSetting(
                                                    "resize.thumb_height",
                                                    parseInt(e.target.value)
                                                )
                                            }
                                            className={inputClass}
                                        />
                                    </div>
                                    <div className={switchRowClass}>
                                        <input
                                            type="checkbox"
                                            checked={settings.resize.keep_aspect_ratio}
                                            onChange={(e) =>
                                                updateSetting(
                                                    "resize.keep_aspect_ratio",
                                                    e.target.checked
                                                )
                                            }
                                            className={checkboxClass}
                                        />
                                        <label className="text-sm font-medium">
                                            Keep Aspect Ratio
                                        </label>
                                    </div>
                                    <div className={switchRowClass}>
                                        <input
                                            type="checkbox"
                                            checked={settings.resize.prevent_upsize}
                                            onChange={(e) =>
                                                updateSetting(
                                                    "resize.prevent_upsize",
                                                    e.target.checked
                                                )
                                            }
                                            className={checkboxClass}
                                        />
                                        <label className="text-sm font-medium">
                                            Prevent Upsizing
                                        </label>
                                    </div>
                                </div>
                            </div>

                            {/* Resize Preview */}
                            {settings?.resize?.enabled && (
                                <div className="mt-4">
                                    <h3 className={`${sectionTitleClass} flex items-center gap-2`}>
                                        <Eye className="h-5 w-5" />
                                        Resize Preview
                                    </h3>
                                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                                        {generatePreviewSizes().map((size, index) => (
                                            <div
                                                key={index}
                                                className="border rounded-lg p-4 text-center"
                                            >
                                                <div
                                                    className="bg-gray-200 mx-auto mb-2 border-2 border-dashed border-gray-300 flex items-center justify-center text-gray-500 text-xs"
                                                    style={{
                                                        width: Math.min(size.width / 4, 80),
                                                        height: Math.min(size.height / 4, 60),
                                                    }}
                                                >
                                                    {size.width}x{size.height}
                                                </div>
                                                <h4 className="font-medium text-sm">{size.name}</h4>
                                                <p className="text-xs text-gray-600">
                                                    {size.width} x {size.height}px
                                                </p>
                                                {size.name === "Thumbnail" &&
                                                    settings.resize.keep_aspect_ratio && (
                                                        <p className="text-xs text-blue-600 mt-1">
                                                            Aspect ratio maintained
                                                        </p>
                                                    )}
                                            </div>
                                        ))}
                                    </div>
                                    <div className="mt-4 p-3 bg-blue-50 rounded-md">
                                        <p className="text-sm text-blue-800">
                                            <strong>Note:</strong> These are preview
                                            representations. Actual resizing will maintain aspect
                                            ratio if enabled, and prevent upsizing if configured.
                                            Thumbnail height ({settings.resize.thumb_height}px)
                                            takes precedence for thumbnails.
                                        </p>
                                    </div>
                                </div>
                            )}
                        </div>
                    </SettingsTabsContent>

                    <SettingsTabsContent value="upload">
                        <div className={panelClass}>
                            <h3 className={sectionTitleClass}>Upload Settings</h3>
                            <div className="space-y-4">
                                <div>
                                    <label className={labelClass}>
                                        Global Max Upload Size (MB)
                                    </label>
                                    <input
                                        type="number"
                                        min="1"
                                        value={settings.upload.max_upload_size}
                                        onChange={(e) =>
                                            updateSetting(
                                                "upload.max_upload_size",
                                                parseInt(e.target.value, 10)
                                            )
                                        }
                                        className={inputClass}
                                    />
                                    <p className="mt-1 text-xs text-gray-500">
                                        Used when a file type does not have its own max size.
                                    </p>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
                                    {uploadSizeFields.map((field) => (
                                        <div key={field.path}>
                                            <label className={labelClass}>{field.label}</label>
                                            <input
                                                type="number"
                                                min="1"
                                                value={getSettingValue(field.path) ?? ""}
                                                placeholder={field.placeholder}
                                                onChange={(e) =>
                                                    updateOptionalNumberSetting(
                                                        field.path,
                                                        e.target.value
                                                    )
                                                }
                                                className={inputClass}
                                            />
                                        </div>
                                    ))}
                                </div>
                                <div className="grid gap-4 xl:grid-cols-2">
                                    {extensionGroups.map((group) => (
                                        <div key={group.path}>{renderExtensionSelector(group)}</div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </SettingsTabsContent>

                    <SettingsTabsContent value="watermark">
                        {/* Watermark Settings */}
                        <div className={panelClass}>
                            <h3 className={sectionTitleClass}>Watermark</h3>
                            <div className="space-y-4">
                                <div className={switchRowClass}>
                                    <input
                                        type="checkbox"
                                        checked={settings.watermark.enabled}
                                        onChange={(e) =>
                                            updateSetting("watermark.enabled", e.target.checked)
                                        }
                                        className={checkboxClass}
                                    />
                                    <label className="text-sm font-medium">Enable Watermark</label>
                                </div>

                                <div className="space-y-2">
                                    <label className={labelClass}>Watermark Image</label>
                                    <div className="flex items-center gap-4">
                                        <input
                                            type="file"
                                            ref={fileInputRef}
                                            onChange={handleFileUpload}
                                            accept="image/*"
                                            className="hidden"
                                            disabled={uploading}
                                        />
                                        <button
                                            onClick={() => fileInputRef.current?.click()}
                                            disabled={uploading}
                                            className="inline-flex items-center gap-2 rounded-md border border-gray-300 bg-white px-3 py-1 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                                        >
                                            <Upload className="h-4 w-4" />
                                            {uploading ? "Uploading..." : "Upload Image"}
                                        </button>
                                        {settings.watermark.image && (
                                            <button
                                                onClick={removeWatermarkImage}
                                                className="inline-flex items-center gap-2 rounded-md border border-red-300 bg-red-50 px-3 py-1 text-sm font-medium text-red-700 shadow-sm hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                                            >
                                                <X className="h-4 w-4" />
                                                Remove
                                            </button>
                                        )}
                                    </div>
                                    {settings.watermark.image && (
                                        <div className="mt-2">
                                            <img
                                                src={settings.watermark.image}
                                                alt="Watermark preview"
                                                className="max-w-32 max-h-32 object-contain border rounded"
                                            />
                                            <p className="text-xs text-gray-500 mt-1">
                                                Current watermark image
                                            </p>
                                        </div>
                                    )}
                                    <input
                                        type="text"
                                        value={settings.watermark.image || ""}
                                        onChange={(e) =>
                                            updateSetting("watermark.image", e.target.value)
                                        }
                                        className={inputClass}
                                        placeholder="Or enter image URL manually"
                                    />
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className={labelClass}>Position</label>
                                        <select
                                            value={settings.watermark.position}
                                            onChange={(e) =>
                                                updateSetting("watermark.position", e.target.value)
                                            }
                                            className={inputClass}
                                        >
                                            <option value="top-left">Top Left</option>
                                            <option value="top-right">Top Right</option>
                                            <option value="bottom-left">Bottom Left</option>
                                            <option value="bottom-right">Bottom Right</option>
                                            <option value="center">Center</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className={labelClass}>Opacity (%)</label>
                                        <input
                                            type="number"
                                            min="0"
                                            max="100"
                                            value={settings.watermark.opacity}
                                            onChange={(e) =>
                                                updateSetting(
                                                    "watermark.opacity",
                                                    parseInt(e.target.value)
                                                )
                                            }
                                            className={inputClass}
                                        />
                                    </div>
                                    <div>
                                        <label className={labelClass}>Size Percentage (%)</label>
                                        <input
                                            type="number"
                                            min="1"
                                            max="100"
                                            value={settings.watermark.size_percentage}
                                            onChange={(e) =>
                                                updateSetting(
                                                    "watermark.size_percentage",
                                                    parseInt(e.target.value)
                                                )
                                            }
                                            className={inputClass}
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>
                    </SettingsTabsContent>

                    <SettingsTabsContent value="folders">
                        {/* Folder Structure */}
                        <div className={panelClass}>
                            <h3 className={sectionTitleClass}>Folder Structure</h3>
                            <div className="space-y-2">
                                <label className={labelClass}>Organization Method</label>
                                <select
                                    value={settings.folder_structure}
                                    onChange={(e) =>
                                        updateSetting("folder_structure", e.target.value)
                                    }
                                    className={selectClass}
                                >
                                    <option value="flat">Flat — Small libraries</option>
                                    <option value="year">By Year</option>
                                    <option value="year_month">By Year/Month — Recommended</option>
                                    <option value="year_month_day">
                                        By Year/Month/Day — High-volume uploads
                                    </option>
                                </select>
                                <p className="text-xs leading-5 text-cTextLightGray">
                                    {settings.folder_structure === "flat"
                                        ? "Keeps files together. Best only for small media libraries."
                                        : settings.folder_structure === "year"
                                          ? "Creates one storage partition per year."
                                          : settings.folder_structure === "year_month_day"
                                            ? "Creates daily partitions for very high upload volumes."
                                            : "Creates balanced monthly partitions for local and cloud storage."}
                                </p>
                            </div>
                        </div>
                    </SettingsTabsContent>
                </SettingsTabs>
            )}
            <div className="sticky bottom-0 z-20 mt-6 flex items-center justify-start gap-2 border-t bg-white/95 px-4 py-3 shadow-[0_-10px_30px_-24px_rgba(15,23,42,0.45)] backdrop-blur">
                <CommonButton
                    label="Save Changes"
                    loadingText="Saving..."
                    onClick={handleSave}
                    isDisabled={!isDirty || !settings || loading}
                    isLoading={saving}
                />
            </div>
        </div>
    );
}
