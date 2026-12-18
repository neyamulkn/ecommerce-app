import { HardDrive, ShieldCheck } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Button } from "@backend/components/ui/button";
import { AppModal } from "@backend/modal/AppModal";

export default function MoveStorageModal({
  open,
  onClose,
  profiles,
  activeProfileId,
  selectedFiles,
  selectedFolderCount,
  saving,
  onMove,
}) {
  const [targetProfileId, setTargetProfileId] = useState("");
  const selectedSourceIds = useMemo(
    () => new Set(selectedFiles.map((file) => Number(file.storage_profile_id))),
    [selectedFiles],
  );
  const targetId = targetProfileId ? Number(targetProfileId) : null;
  const eligibleFileCount = selectedFiles.filter(
    (file) => Number(file.storage_profile_id) !== targetId,
  ).length;
  const skippedFileCount = selectedFiles.length - eligibleFileCount;
  const canSubmit = Boolean(targetId) && (eligibleFileCount > 0 || selectedFolderCount > 0);

  useEffect(() => {
    if (!open) return;

    const soleSourceId = selectedSourceIds.size === 1
      ? Array.from(selectedSourceIds)[0]
      : null;
    const preferred = profiles.find(
      (profile) => soleSourceId && Number(profile.id) !== soleSourceId,
    ) || profiles.find(
      (profile) => Number(profile.id) === Number(activeProfileId),
    ) || profiles[0];

    setTargetProfileId(preferred ? String(preferred.id) : "");
  }, [activeProfileId, open, profiles, selectedSourceIds]);

  if (!open) return null;

  return (
    <AppModal
      openModal={open}
      onClose={onClose}
      title="Move to Storage"
      subTitle="Choose where the selected media should be stored. Your default upload storage will not change."
      maxWidth="min-w-full sm:min-w-[560px]"
    >
      <div className="space-y-4 border-t pt-4">
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">Target storage</label>
          <select
            value={targetProfileId}
            onChange={(event) => setTargetProfileId(event.target.value)}
            className="h-10 w-full rounded-md border px-3 text-sm"
            disabled={saving}
          >
            {profiles.map((profile) => (
              <option key={profile.id} value={profile.id}>
                {profile.name}{profile.is_default ? " — Default for new uploads" : ""}
              </option>
            ))}
          </select>
        </div>

        <div className="rounded-md border bg-slate-50 p-3 text-sm text-slate-700">
          <div className="flex items-start gap-3">
            <HardDrive size={19} className="mt-0.5 shrink-0 text-blue-600" />
            <div className="space-y-1">
              <p className="font-medium">
                {selectedFiles.length} file{selectedFiles.length === 1 ? "" : "s"}
                {selectedFolderCount > 0
                  ? ` and ${selectedFolderCount} folder${selectedFolderCount === 1 ? "" : "s"}`
                  : ""} selected
              </p>
              {selectedFiles.length > 0 ? (
                <p className="text-xs text-slate-500">
                  {eligibleFileCount} eligible to move · {skippedFileCount} already in target
                </p>
              ) : null}
              {selectedFolderCount > 0 ? (
                <p className="text-xs text-slate-500">
                  Folder contents and nested folders will be checked in the background.
                </p>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
          <ShieldCheck size={17} className="mt-0.5 shrink-0" />
          <p>Each file is copied and verified before its database reference is switched and the old copy is removed.</p>
        </div>

        {!canSubmit ? (
          <p className="text-sm text-amber-600">All selected files already use this storage.</p>
        ) : null}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={() => onMove(targetId)}
            disabled={!canSubmit || saving}
            className="bg-blue-600 text-white hover:bg-blue-700"
          >
            {saving ? "Queuing..." : "Start Migration"}
          </Button>
        </div>
      </div>
    </AppModal>
  );
}
