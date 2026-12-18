import { useEffect, useState } from "react";
import { LoaderCircle, Plus, Save, Trash2 } from "lucide-react";

import { Button } from "@backend/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@backend/components/ui/dialog";
import { Input } from "@backend/components/ui/input";
import { Label } from "@backend/components/ui/label";
import { toastNotify } from "@backend/utils/toast";

import { channelMeta, conversationsService } from "../../services/conversationsService";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";

const EMPTY = { greeting: "", ice_breakers: [], persistent_menu: [], get_started_payload: "GET_STARTED" };

/**
 * Greeting, ice breakers and persistent menu for a Messenger or Instagram
 * account — what a first-time visitor sees before they type anything.
 */
export default function ChannelEntryPointsModal({ open, account, onClose }) {
    const [form, setForm] = useState(EMPTY);
    const [pushedAt, setPushedAt] = useState(null);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);

    const channel = channelMeta(account?.channel);

    useEffect(() => {
        if (!open || !account) return;

        setLoading(true);
        conversationsService.accounts
            .profile(account.id)
            .then((response) => {
                const data = response.data?.data || {};
                setForm({ ...EMPTY, ...(data.profile || {}) });
                setPushedAt(data.pushed_at || null);
            })
            .catch((error) => toastNotify.error(error.response?.data?.message || "Could not load the entry points."))
            .finally(() => setLoading(false));
    }, [open, account]);

    const setField = (key, value) => setForm((current) => ({ ...current, [key]: value }));

    const setListItem = (key, index, field, value) =>
        setForm((current) => {
            const list = [...(current[key] || [])];
            list[index] = { ...list[index], [field]: value };
            return { ...current, [key]: list };
        });

    const addListItem = (key, item) => setForm((current) => ({ ...current, [key]: [...(current[key] || []), item] }));
    const removeListItem = (key, index) =>
        setForm((current) => ({ ...current, [key]: (current[key] || []).filter((_, i) => i !== index) }));

    const submit = async (event) => {
        event.preventDefault();
        setSaving(true);
        try {
            const response = await conversationsService.accounts.updateProfile(account.id, form);
            setPushedAt(response.data?.data?.pushed_at || null);
            toastNotify.success(response.data?.message || "Entry points published.");
            onClose(true);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Could not publish the entry points.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={(value) => !value && !saving && onClose(false)}>
            <DialogContent className="sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>{channel.label} entry points — {account?.label}</DialogTitle>
                </DialogHeader>

                {loading ? (
                    <div className="flex min-h-48 items-center justify-center"><LoaderCircle className="animate-spin text-cPrimary600" /></div>
                ) : (
                    <form onSubmit={submit} className="max-h-[70vh] space-y-5 overflow-y-auto pr-1">
                        <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs leading-5 text-slate-500 dark:bg-slate-800/60">
                            Saving publishes these straight to Meta. Clearing a field removes it from {channel.label}.
                            {pushedAt && <> Last published {formatDateTime(pushedAt)}.</>}
                        </p>

                        <div>
                            <Label>Greeting <span className="text-xs font-normal text-slate-400">(shown above the Get Started button, max 160 characters)</span></Label>
                            <textarea
                                rows={2}
                                maxLength={160}
                                value={form.greeting || ""}
                                onChange={(event) => setField("greeting", event.target.value)}
                                placeholder="Hi! Ask us about products, orders and delivery."
                                className="w-full rounded-md border border-slate-200 bg-background px-3 py-2 text-sm dark:border-slate-700"
                            />
                        </div>

                        <ListEditor
                            title="Ice breakers"
                            hint="Up to four tappable starter questions. Questions are limited to 80 characters."
                            items={form.ice_breakers || []}
                            max={4}
                            onAdd={() => addListItem("ice_breakers", { question: "", payload: "" })}
                            onRemove={(index) => removeListItem("ice_breakers", index)}
                            renderItem={(item, index) => (
                                <Input
                                    value={item.question || ""}
                                    maxLength={80}
                                    onChange={(event) => setListItem("ice_breakers", index, "question", event.target.value)}
                                    placeholder="Is this product in stock?"
                                    required
                                />
                            )}
                        />

                        <ListEditor
                            title="Persistent menu"
                            hint="Up to three always-visible items. Add a link, or leave it blank to send a button tap into the Inbox."
                            items={form.persistent_menu || []}
                            max={3}
                            onAdd={() => addListItem("persistent_menu", { title: "", url: "" })}
                            onRemove={(index) => removeListItem("persistent_menu", index)}
                            renderItem={(item, index) => (
                                <div className="grid flex-1 gap-2 sm:grid-cols-2">
                                    <Input
                                        value={item.title || ""}
                                        maxLength={30}
                                        onChange={(event) => setListItem("persistent_menu", index, "title", event.target.value)}
                                        placeholder="Browse packages"
                                        required
                                    />
                                    <Input
                                        type="url"
                                        value={item.url || ""}
                                        onChange={(event) => setListItem("persistent_menu", index, "url", event.target.value)}
                                        placeholder="https://example.com/packages (optional)"
                                    />
                                </div>
                            )}
                        />

                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => onClose(false)}>Cancel</Button>
                            <Button type="submit" disabled={saving} className="gap-2">
                                {saving ? <LoaderCircle size={14} className="animate-spin" /> : <Save size={14} />}
                                {saving ? "Publishing…" : "Publish to Meta"}
                            </Button>
                        </DialogFooter>
                    </form>
                )}
            </DialogContent>
        </Dialog>
    );
}

function ListEditor({ title, hint, items, max, onAdd, onRemove, renderItem }) {
    return (
        <section className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
            <div className="flex items-start justify-between gap-3">
                <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{title}</p>
                    <p className="text-xs text-slate-400">{hint}</p>
                </div>
                <Button type="button" size="sm" variant="outline" className="gap-1" disabled={items.length >= max} onClick={onAdd}>
                    <Plus size={13} />Add
                </Button>
            </div>

            {items.length === 0 ? (
                <p className="mt-3 text-xs text-slate-400">None configured.</p>
            ) : (
                <div className="mt-3 space-y-2">
                    {items.map((item, index) => (
                        <div key={index} className="flex items-start gap-2">
                            {renderItem(item, index)}
                            <button
                                type="button"
                                onClick={() => onRemove(index)}
                                title={`Remove ${title.toLowerCase()} item`}
                                className="mt-1.5 shrink-0 text-slate-400 hover:text-red-600"
                            >
                                <Trash2 size={15} />
                            </button>
                        </div>
                    ))}
                </div>
            )}
        </section>
    );
}
