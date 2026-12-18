import { Database, File, Folder, Star, Trash2 } from "lucide-react";
import React from "react";

export default function MediaStatsCards({
  stats,
  filters,
  onReset,
  onUpdateFilters,
}) {
  if (!stats) return null;

  return (
    <div className="grid gap-3 grid-cols-2 md:grid-cols-2 xl:grid-cols-5">
      <button type="button" onClick={onReset} className="rounded-md border bg-white p-3 text-left transition hover:bg-slate-50">
        <div className="flex items-center gap-2 text-xs font-medium uppercase text-slate-500"><File size={15} />Total Files</div>
        <div className="mt-1 text-lg font-semibold text-slate-800">{stats.total_files}</div>
      </button>
      <button type="button" onClick={onReset} className="rounded-md border bg-white p-3 text-left transition hover:bg-slate-50">
        <div className="flex items-center gap-2 text-xs font-medium uppercase text-slate-500"><Folder size={15} /> Folders</div>
        <div className="mt-1 text-lg font-semibold text-slate-800">{stats.total_folders}</div>
      </button>
      <button type="button" onClick={() => onUpdateFilters({ ...filters, favorite_status: "favorite" })} className="rounded-md border bg-white p-3 text-left transition hover:bg-slate-50">
        <div className="flex items-center gap-2 text-xs font-medium uppercase text-slate-500"><Star size={15} /> Favorites Files</div>
        <div className="mt-1 text-lg font-semibold text-slate-800">{stats.favorite_files}</div>
      </button>
      <button type="button" onClick={() => {onReset(); onUpdateFilters({ ...filters, trash_status: "trash" })}} className="rounded-md border bg-white p-3 text-left transition hover:bg-slate-50">
        <div className="flex items-center gap-2 text-xs font-medium uppercase text-slate-500"><Trash2 size={15} /> Trash</div>
        <div className="mt-1 text-lg font-semibold text-slate-800">{stats.trash_files}</div>
      </button>
      <div className="rounded-md border bg-white p-3">
        <div className="flex items-center gap-2 text-xs font-medium uppercase text-slate-500"><Database size={15} /> Storage</div>
        <div className="mt-1 text-lg font-semibold text-slate-800">{stats.total_size}</div>
      </div>
    </div>
  );
}
