import { Upload, XCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import api from "@backend/api/axios";
import { useSiteSetting } from "@backend/helpers/SiteSettings";
import { AppModal } from "@backend/modal/AppModal";
import { getUploadHelpText, getUploadTitleText, validateUploadFile } from "@backend/modal/media/components/mediaUploadRules";
import { toastNotify } from "@backend/utils/toast";

export default function UploadMediaModal({ open, onClose, folderId, onUploaded }) {
  const mediaSettings = useSiteSetting("media_settings.upload") || {};
  const fileInputRef = useRef(null);
  const cancelTokens = useRef({});
  const [uploadQueue, setUploadQueue] = useState([]);

  const validateFile = (file) => {
    const validationMessage = validateUploadFile(file, "all", mediaSettings);

    if (validationMessage) {
      toastNotify.error(validationMessage);
      return false;
    }

    return true;
  };

  const uploadSingleFile = async (fileObj) => {
    const { file, id } = fileObj;

    try {
      const formData = new FormData();
      formData.append("files[]", file);
      formData.append("library_visible", "1");

      if (folderId) {
        formData.append("folder_id", folderId);
      }

      const controller = new AbortController();
      cancelTokens.current[id] = controller;

      setUploadQueue((prev) => prev.map((item) => (
        item.id === id ? { ...item, status: "uploading" } : item
      )));

      const response = await api.post("/media", formData, {
        headers: { "Content-Type": "multipart/form-data" },
        signal: controller.signal,
        onUploadProgress: (event) => {
          const progress = event.total ? Math.round((event.loaded / event.total) * 100) : 0;
          setUploadQueue((prev) => prev.map((item) => (
            item.id === id ? { ...item, progress } : item
          )));
        },
      });

      setUploadQueue((prev) => prev.filter((item) => item.id !== id));
      onUploaded(response.data?.[0]?.image || null);
    } catch (error) {
      if (error.name === "CanceledError") {
        toastNotify.info(`Upload canceled: ${file.name}`);
        return;
      }

      setUploadQueue((prev) => prev.map((item) => (
        item.id === id
          ? { ...item, status: "error", message: error.response?.data?.message || "Upload failed" }
          : item
      )));
      toastNotify.error(error.response?.data?.message || "Upload failed");
    }
  };

  const handleFiles = (files) => {
    const validFiles = Array.from(files || [])
      .filter(validateFile)
      .map((file, index) => ({
        id: `${file.name}-${Date.now()}-${index}`,
        file,
        progress: 0,
        status: "pending",
      }));

    if (!validFiles.length) return;

    setUploadQueue((prev) => [...prev, ...validFiles]);
    validFiles.forEach(uploadSingleFile);
  };

  const cancelUpload = (id) => {
    cancelTokens.current[id]?.abort();
    setUploadQueue((prev) => prev.filter((item) => item.id !== id));
  };

  useEffect(() => {
    if (!open) {
      setUploadQueue([]);
    }
  }, [open]);

  if (!open) return null;

  return (
    <AppModal openModal={open} onClose={onClose} title="Upload Media" subTitle="Upload new files to your media library." maxWidth="min-w-full sm:min-w-[720px]">
      <div className="space-y-4 border-t pt-4">
        <div
          title={getUploadTitleText(mediaSettings, "all")}
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            handleFiles(event.dataTransfer.files);
          }}
          className="flex min-h-48 cursor-pointer flex-col items-center justify-center rounded-md border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center transition hover:border-blue-400 hover:bg-blue-50"
        >
          <Upload size={36} className="mb-3 text-slate-400" />
          <p className="font-medium text-slate-700">Drag and drop files here, or click to browse</p>
          <p className="mt-1 text-xs text-slate-500">
            {getUploadHelpText(mediaSettings, "all")}
          </p>
          <input
            ref={fileInputRef}
            type="file"
            hidden
            multiple
            onChange={(event) => handleFiles(event.target.files)}
          />
        </div>

        <div className="space-y-2">
          {uploadQueue.map((item) => (
            <div key={item.id} className="flex items-center gap-3 rounded-md border bg-white p-3">
              <div className="flex-1">
                <div className="mb-1 flex items-center justify-between gap-3 text-xs text-slate-600">
                  <span className="truncate">{item.file.name}</span>
                  <span>{item.status === "error" ? "Failed" : `${item.progress}%`}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={`h-full ${item.status === "error" ? "bg-red-500" : "bg-blue-600"}`}
                    style={{ width: `${item.status === "error" ? 100 : item.progress}%` }}
                  />
                </div>
                {item.message && <p className="mt-1 text-xs text-red-600">{item.message}</p>}
              </div>
              <button type="button" onClick={() => cancelUpload(item.id)} className="text-red-500">
                <XCircle size={18} />
              </button>
            </div>
          ))}
        </div>
      </div>
    </AppModal>
  );
}
