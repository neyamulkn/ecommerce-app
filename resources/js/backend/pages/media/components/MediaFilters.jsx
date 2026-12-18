import { Filter, X } from "lucide-react";
import React from "react";

import { Button } from "@backend/components/ui/button";

const defaultFilters = {
  file_type: "all",
  alt_status: "all",
  favorite_status: "all",
  trash_status: "active",
  duplicate_status: "all",
  date_from: "",
  date_to: "",
  min_size_kb: "",
  max_size_kb: "",
};

export { defaultFilters };

export default function MediaFilters({ filters, onChange, onReset }) {
  const updateFilter = (key, value) => {
    onChange({ ...filters, [key]: value });
  };

  const hasActiveFilters = Object.entries(filters).some(([key, value]) => {
    if (key === "file_type" || key === "alt_status" || key === "favorite_status" || key === "duplicate_status") {
      return value !== "all";
    }

    if (key === "trash_status") {
      return value !== "active";
    }

    return value !== "";
  });

  return (
    <div className="rounded-md border bg-white p-3">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-medium text-slate-700">
          <Filter size={16} />
          Filters
        </div>
        {hasActiveFilters && (
          <Button type="button" variant="outline" onClick={onReset} className="h-8 px-2 text-xs">
            <X size={14} />
            Clear
          </Button>
        )}
      </div>

      <div className="grid gap-3 grid-cols-2 md:grid-cols-6 xl:grid-cols-5 2xl:grid-cols-9">
        <label className="grid gap-1 text-xs font-medium text-slate-600">
          File Type
          <select
            value={filters.file_type}
            onChange={(event) => updateFilter("file_type", event.target.value)}
            className="h-9 rounded-md border px-2 text-sm font-normal text-slate-700"
          >
            <option value="all">All files</option>
            <option value="image">Images</option>
            <option value="svg">SVG</option>
            <option value="video">Videos</option>
            <option value="audio">Audio</option>
            <option value="archive">Archives</option>
            <option value="document">Documents</option>
          </select>
        </label>

        <label className="grid gap-1 text-xs font-medium text-slate-600">
          Favorites
          <select
            value={filters.favorite_status}
            onChange={(event) => updateFilter("favorite_status", event.target.value)}
            className="h-9 rounded-md border px-2 text-sm font-normal text-slate-700"
          >
            <option value="all">Any favorite</option>
            <option value="favorite">Favorites only</option>
            <option value="not_favorite">Not favorite</option>
          </select>
        </label>


        <label className="grid gap-1 text-xs font-medium text-slate-600">
          Duplicates
          <select
            value={filters.duplicate_status}
            onChange={(event) => updateFilter("duplicate_status", event.target.value)}
            className="h-9 rounded-md border px-2 text-sm font-normal text-slate-700"
          >
            <option value="all">Any duplicate</option>
            <option value="duplicates">Duplicates only</option>
          </select>
        </label>

        <label className="grid gap-1 text-xs font-medium text-slate-600">
          From Date
          <input
            type="date"
            value={filters.date_from}
            onChange={(event) => updateFilter("date_from", event.target.value)}
            className="h-9 rounded-md border px-2 text-sm font-normal text-slate-700"
          />
        </label>

        <label className="grid gap-1 text-xs font-medium text-slate-600">
          To Date
          <input
            type="date"
            value={filters.date_to}
            onChange={(event) => updateFilter("date_to", event.target.value)}
            className="h-9 rounded-md border px-2 text-sm font-normal text-slate-700"
          />
        </label>

        <label className="grid gap-1 text-xs font-medium text-slate-600">
          Min Size KB
          <input
            type="number"
            min="0"
            value={filters.min_size_kb}
            onChange={(event) => updateFilter("min_size_kb", event.target.value)}
            className="h-9 rounded-md border max-w-35 px-2 text-sm font-normal text-slate-700"
            placeholder="0"
          />
        </label>

        <label className="grid gap-1 text-xs font-medium text-slate-600">
          Max Size KB
          <input
            type="number"
            min="0"
            value={filters.max_size_kb}
            onChange={(event) => updateFilter("max_size_kb", event.target.value)}
            className="h-9 rounded-md border max-w-35 px-2 text-sm font-normal text-slate-700"
            placeholder="1024"
          />
        </label>
      </div>
    </div>
  );
}
