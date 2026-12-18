import { Check, Copy, Loader } from "lucide-react";
import React, { useEffect, useState } from "react";

import { Button } from "@backend/components/ui/button";
import { AppModal } from "@backend/modal/AppModal";

const emptyForm = {
  title: "",
  alt_text: "",
  caption: "",
  description: "",
};

export default function MediaInfoModal({ image, onClose, onCopyLink, onSave }) {
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!image) {
      setForm(emptyForm);
      return;
    }

    setForm({
      title: image.title || image.original_name || "",
      alt_text: image.alt_text || "",
      caption: image.caption || "",
      description: image.description || "",
    });
  }, [image]);

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!image) return;

    setSaving(true);
    try {
      await onSave(image, form);
    } finally {
      setSaving(false);
    }
  };

  const displayName = image?.title || image?.original_name || image?.filename || "Untitled media";

  return (
    <AppModal
      openModal={!!image}
      onClose={onClose}
      title="File Details"
      maxWidth="min-w-full sm:min-w-[720px]"
    >
      {image && (
        <form onSubmit={submit} className="grid gap-5 border-t pt-4 lg:grid-cols-[260px_minmax(0,1fr)]">
          <div className="space-y-4">
            <div className="flex min-h-52 items-center justify-center rounded-md bg-slate-100">
              <img
                src={image.url}
                alt={image.alt_text || displayName}
                className="max-h-72 max-w-full object-contain"
              />
            </div>
            <div className="grid gap-3 text-sm">
              <div>
                <p className="text-xs text-slate-500">Display name</p>
                <p className="break-all font-medium text-slate-800">{displayName}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Original file name</p>
                <p className="break-all text-slate-700">{image.original_name}</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-xs text-slate-500">Size</p>
                  <p>{image.size || "-"}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Type</p>
                  <p className="break-all">{image.mime_type || "-"}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Width</p>
                  <p>{image.width || "-"}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Height</p>
                  <p>{image.height || "-"}</p>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="grid gap-2">
              <label className="text-sm font-medium text-slate-700" htmlFor="media-title">Display Name</label>
              <input
                id="media-title"
                value={form.title}
                onChange={(event) => updateField("title", event.target.value)}
                className="h-10 rounded-md border px-3 text-sm"
                placeholder="Display name"
                maxLength={255}
              />
            </div>

            <div className="grid gap-2">
              <label className="text-sm font-medium text-slate-700" htmlFor="media-alt-text">Alt Text</label>
              <input
                id="media-alt-text"
                value={form.alt_text}
                onChange={(event) => updateField("alt_text", event.target.value)}
                className="h-10 rounded-md border px-3 text-sm"
                placeholder="Describe the image for accessibility"
                maxLength={255}
              />
            </div>

            <div className="grid gap-2">
              <label className="text-sm font-medium text-slate-700" htmlFor="media-caption">Caption</label>
              <input
                id="media-caption"
                value={form.caption}
                onChange={(event) => updateField("caption", event.target.value)}
                className="h-10 rounded-md border px-3 text-sm"
                placeholder="Short caption"
                maxLength={255}
              />
            </div>

            <div className="grid gap-2">
              <label className="text-sm font-medium text-slate-700" htmlFor="media-description">Description</label>
              <textarea
                id="media-description"
                value={form.description}
                onChange={(event) => updateField("description", event.target.value)}
                className="min-h-28 resize-y rounded-md border px-3 py-2 text-sm"
                placeholder="Internal notes or longer description"
                maxLength={5000}
              />
            </div>

            <div>
              <p className="text-xs text-slate-500">URL</p>
              <div className="mt-1 flex gap-2">
                <input
                  readOnly
                  value={image?.url.includes('://') ? image?.url : window.location.origin + image?.url}
                  onClick={(event) => event.target.select()}
                  className="min-w-0 flex-1 rounded-md border px-3 py-2 text-xs"
                />
                <Button type="button" onClick={() => onCopyLink(image?.url.includes('://') ? image?.url : window.location.origin + image?.url)} className="bg-slate-700 text-white hover:bg-slate-800">
                  <Copy size={16} />
                </Button>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t pt-4">
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving} className="bg-blue-600 text-white hover:bg-blue-700">
                {saving ? <Loader size={16} className="animate-spin" /> : <Check size={16} />}
                Save Changes
              </Button>
            </div>
          </div>
        </form>
      )}
    </AppModal>
  );
}
