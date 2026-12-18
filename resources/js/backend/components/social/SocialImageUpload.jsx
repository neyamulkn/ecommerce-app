import { LoaderCircle, Upload, X } from "lucide-react";
import { useState } from "react";

import api from "@backend/api/axios";
import { useSiteSetting } from "@backend/helpers/SiteSettings";
import { validateUploadFile } from "@backend/modal/media/components/mediaUploadRules";
import { toastNotify } from "@backend/utils/toast";

export default function SocialImageUpload({
    value = "",
    label = "Social profile",
    compact = false,
    onChange,
}) {
    const [uploading, setUploading] = useState(false);
    const mediaSettings = useSiteSetting("media_settings.upload") || {};

    const uploadImage = async (event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;

        const message = validateUploadFile(file, "image", mediaSettings);
        if (message) {
            toastNotify.error(message);
            return;
        }

        setUploading(true);

        try {
            const formData = new FormData();
            formData.append("files[]", file);
            formData.append("file_type", "image");

            const response = await api.post("/media", formData, {
                headers: { "Content-Type": "multipart/form-data" },
            });
            const uploadedMedia = response.data?.[0]?.image;
            const imageUrl = typeof uploadedMedia === "string" ? uploadedMedia : uploadedMedia?.url;

            if (!imageUrl) {
                throw new Error("Uploaded image URL is missing.");
            }

            onChange?.(String(imageUrl));
        } catch (error) {
            toastNotify.error(
                error.response?.data?.message || error.message || "Image upload failed"
            );
        } finally {
            setUploading(false);
        }
    };

    if (compact) {
        return (
            <div className="inline-flex max-w-full items-center gap-2">
                <button
                    type="button"
                    disabled={uploading}
                    className="relative flex h-10 w-56 max-w-full items-center justify-center gap-2 rounded-lg border border-dashed border-cGray200 bg-cGray50 px-3 text-sm font-medium text-cGray600 transition hover:border-cPrimary300 hover:bg-cPrimary50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                    {uploading ? (
                        <LoaderCircle className="h-4 w-4 shrink-0 animate-spin" />
                    ) : value ? (
                        <img
                            src={value}
                            alt={`${label} image`}
                            className="h-7 w-7 shrink-0 rounded object-cover"
                        />
                    ) : (
                        <Upload className="h-4 w-4 shrink-0" />
                    )}
                    <span className="truncate">
                        {uploading ? "Uploading..." : value ? "Change Image" : "Upload Image"}
                    </span>
                    <input
                        type="file"
                        accept="image/*"
                        disabled={uploading}
                        onChange={uploadImage}
                        className="absolute inset-0 cursor-pointer opacity-0 disabled:cursor-not-allowed"
                    />
                </button>

                {value ? (
                    <button
                        type="button"
                        title="Remove image"
                        onClick={() => onChange?.("")}
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-red-100 text-red-500 transition hover:bg-red-50"
                    >
                        <X className="h-4 w-4" />
                    </button>
                ) : null}
            </div>
        );
    }

    return (
        <div className="space-y-2">
            {value ? (
                <div className="relative overflow-hidden rounded border border-gray-200 bg-gray-50 p-2">
                    <img
                        src={value}
                        alt={`${label} image`}
                        className="h-24 w-full object-contain"
                    />
                    <button
                        type="button"
                        title="Remove image"
                        onClick={() => onChange?.("")}
                        className="absolute right-2 top-2 rounded bg-white p-1 text-red-600 shadow"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>
            ) : null}

            <button
                type="button"
                disabled={uploading}
                className="relative flex w-full items-center justify-center gap-2 rounded border border-dashed border-gray-300 bg-gray-50 px-3 py-3 text-sm text-gray-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
                {uploading ? (
                    <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : (
                    <Upload className="h-4 w-4" />
                )}
                {uploading ? "Uploading..." : value ? "Change Image" : "Upload Image"}
                <input
                    type="file"
                    accept="image/*"
                    disabled={uploading}
                    onChange={uploadImage}
                    className="absolute inset-0 cursor-pointer opacity-0 disabled:cursor-not-allowed"
                />
            </button>
        </div>
    );
}
