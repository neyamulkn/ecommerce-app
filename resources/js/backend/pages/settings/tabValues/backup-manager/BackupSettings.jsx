import { HelpCircle, Save, Settings } from "lucide-react";
import { useState } from "react";

import { Button } from "@backend/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@backend/components/ui/dialog";
import { Spinner } from "@backend/components/ui/spinner";

export default function BackupSettings({ open, onOpenChange, settings, setSettings, loading, onSave }) {
    const [guideOpen, setGuideOpen] = useState(false);
    const update = (key, value) => setSettings((prev) => ({ ...prev, [key]: value }));

    return (
        <>
            <BackupSettingsModal
                open={open}
                settings={settings}
                loading={loading}
                update={update}
                onSave={onSave}
                onGuide={() => setGuideOpen(true)}
                onOpenChange={onOpenChange}
            />
            <BackupSettingsGuideModal open={guideOpen} onOpenChange={setGuideOpen} />
        </>
    );
}

function BackupSettingsModal({ open, settings, loading, update, onSave, onGuide, onOpenChange }) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[90vh] w-[min(860px,calc(100vw-2rem))] overflow-y-auto rounded-2xl">
                <DialogHeader>
                    <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-sky-50 text-sky-600">
                        <Settings className="h-5 w-5" />
                    </div>
                    <DialogTitle>Database Backup Settings</DialogTitle>
                    <DialogDescription className="leading-6">
                        Configure your database backup schedule, storage, retention, and update safety.
                    </DialogDescription>
                </DialogHeader>

                <div className="grid gap-4 md:grid-cols-2">
                    <ToggleRow
                        label="Enable auto backup"
                        checked={settings.auto_backup_enabled}
                        onChange={(checked) => update("auto_backup_enabled", checked)}
                    />
                    <ToggleRow
                        label="Backup before system update"
                        description="Recommended. Creates a database safety backup before installing updates so rollback can restore database changes."
                        checked={settings.backup_before_update}
                        onChange={(checked) => update("backup_before_update", checked)}
                    />
                    <SelectRow
                        label="Frequency"
                        value={settings.auto_backup_frequency}
                        onChange={(value) => update("auto_backup_frequency", value)}
                        options={["daily", "weekly", "monthly"]}
                    />
                    <label className="space-y-2">
                        <span className="text-sm font-medium text-settings-ink">Backup time</span>
                        <input
                            type="time"
                            value={String(settings.auto_backup_time || "02:00").slice(0, 5)}
                            onChange={(event) => update("auto_backup_time", event.target.value)}
                            className="h-10 w-full rounded-xl border border-border/80 bg-white px-3 text-sm"
                        />
                    </label>
                    <SelectRow
                        label="Storage disk"
                        description="For Wasabi, R2, MinIO, or other compatible providers, configure them as S3."
                        value={settings.backup_disk}
                        onChange={(value) => update("backup_disk", value)}
                        options={["local", "s3"]}
                    />
                    <label className="space-y-2">
                        <span className="text-sm font-medium text-settings-ink">Retention limit</span>
                        <input
                            type="number"
                            min="1"
                            max="100"
                            value={settings.retention_limit || 10}
                            onChange={(event) => update("retention_limit", Number(event.target.value || 1))}
                            className="h-10 w-full rounded-xl border border-border/80 bg-white px-3 text-sm"
                        />
                    </label>
                    <ToggleRow
                        label="Auto delete old backups"
                        checked={settings.auto_delete_old_backups}
                        onChange={(checked) => update("auto_delete_old_backups", checked)}
                    />
                </div>

                <p className="text-xs leading-5 text-settings-subtle">
                    Automatic backups require the Laravel scheduler to be running on your hosting. Times use your app timezone.
                    Back up website files and uploads through your hosting or cPanel.
                </p>

                <DialogFooter className="gap-2 sm:justify-between">
                    <Button type="button" variant="outline" onClick={onGuide}>
                        <HelpCircle className="h-4 w-4" />
                        Guide
                    </Button>
                    <Button onClick={onSave} disabled={loading}>
                        {loading ? <Spinner className="h-4 w-4" /> : <Save className="h-4 w-4" />}
                        Save Settings
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function BackupSettingsGuideModal({ open, onOpenChange }) {
    const recommendations = [
        ["Auto backup", "Enable on production so the system creates scheduled recovery points."],
        ["Website files", "Use hosting or cPanel backups for application files and uploads. This page backs up your database only."],
        ["Frequency", "Daily is best for active sites. Weekly is enough for low-change admin panels."],
        ["Storage disk", "Use local for simple installs. Use S3 for AWS S3 or S3-compatible providers configured like Media Settings."],
        ["Retention", "Keep 10 backups by default. Increase it only if storage is monitored."],
        ["System update", "Keep enabled. Updates already back up changed files; this adds database rollback safety."],
    ];

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[90vh] w-[min(760px,calc(100vw-2rem))] overflow-y-auto rounded-2xl">
                <DialogHeader>
                    <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-sky-50 text-sky-600">
                        <HelpCircle className="h-5 w-5" />
                    </div>
                    <DialogTitle>Backup settings guide</DialogTitle>
                    <DialogDescription className="leading-6">
                        Recommended defaults for reliable scheduled backups and safe system update rollback.
                    </DialogDescription>
                </DialogHeader>

                <div className="grid gap-3 sm:grid-cols-2">
                    {recommendations.map(([title, description]) => (
                        <div key={title} className="rounded-xl border border-border/70 bg-muted/20 p-4">
                            <p className="text-sm font-semibold text-settings-ink">{title}</p>
                            <p className="mt-2 text-sm leading-6 text-settings-subtle">{description}</p>
                        </div>
                    ))}
                </div>

                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                    <p className="text-sm font-semibold text-emerald-800">Best production setup</p>
                    <p className="mt-2 text-sm leading-6 text-emerald-700">
                        Enable auto backup, run it daily during low traffic, keep 10 backups,
                        and keep backup before system update enabled.
                    </p>
                </div>

                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                    <p className="text-sm font-semibold text-amber-800">When update backup is off</p>
                    <p className="mt-2 text-sm leading-6 text-amber-700">
                        Rollback can restore changed update files, but database changes from migrations or update
                        scripts cannot be restored automatically.
                    </p>
                </div>
            </DialogContent>
        </Dialog>
    );
}

function ToggleRow({ label, description, checked, onChange }) {
    return (
        <label className="flex items-center justify-between gap-3 rounded-2xl border border-border/70 bg-muted/20 px-4 py-3">
            <span>
                <span className="block text-sm font-medium text-settings-ink">{label}</span>
                {description ? <span className="mt-1 block text-xs leading-5 text-settings-subtle">{description}</span> : null}
            </span>
            <input type="checkbox" checked={!!checked} onChange={(event) => onChange(event.target.checked)} />
        </label>
    );
}

function SelectRow({ label, description, value, onChange, options }) {
    return (
        <label className="space-y-2">
            <span className="text-sm font-medium text-settings-ink">{label}</span>
            <select
                value={value || options[0]}
                onChange={(event) => onChange(event.target.value)}
                className="h-10 w-full rounded-xl border border-border/80 bg-white px-3 text-sm capitalize"
            >
                {options.map((option) => (
                    <option key={option} value={option}>
                        {option.replace("_", " ")}
                    </option>
                ))}
            </select>
            {description ? <span className="block text-xs leading-5 text-settings-subtle">{description}</span> : null}
        </label>
    );
}
