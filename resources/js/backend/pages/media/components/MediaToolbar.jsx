import { FolderPlus, Grid3X3, List, Search, Upload } from "lucide-react";
import React from "react";

import { Button } from "@backend/components/ui/button";

export default function MediaToolbar({
  searchInput,
  sortBy,
  viewMode,
  visibleItemCount,
  allVisibleSelected,
  someVisibleSelected,
  total,
  onSearchSubmit,
  onSearchInputChange,
  onSortChange,
  onViewModeChange,
  onSelectAllVisible,
  onAddFolder,
  onUpload,
}) {
  return (
    <div className="flex flex-col gap-3 rounded-md border bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
      <form onSubmit={onSearchSubmit} className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          value={searchInput}
          onChange={(event) => onSearchInputChange(event.target.value)}
          type="text"
          placeholder="Search file name..."
          className="h-9 w-full rounded-md border px-3 text-sm sm:w-64"
        />
        <Button type="submit" variant="outline" className="h-9">
          <Search size={16} />
          Search
        </Button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2 lg:justify-end">
        <select
          value={sortBy}
          onChange={(event) => onSortChange(event.target.value)}
          className="h-9 rounded-md border px-2 text-sm"
        >
          <option value="newest">Newest</option>
          <option value="oldest">Oldest</option>
          <option value="largest">Largest</option>
          <option value="smallest">Smallest</option>
        </select>

        {viewMode === "grid" && visibleItemCount > 0 && (
          <label className="flex h-9 cursor-pointer items-center gap-2 rounded-md border bg-white px-3 text-sm text-slate-700 transition hover:bg-slate-50">
            <input
              type="checkbox"
              checked={allVisibleSelected}
              ref={(element) => {
                if (element) {
                  element.indeterminate = someVisibleSelected;
                }
              }}
              onChange={onSelectAllVisible}
            />
            Select All ({total})
          </label>
        )}

        <div className="flex overflow-hidden rounded-md border">
          <button
            type="button"
            onClick={() => onViewModeChange("grid")}
            className={`flex h-9 w-10 items-center justify-center ${viewMode === "grid" ? "bg-slate-700 text-white" : "bg-white text-slate-700"}`}
            title="Grid view"
          >
            <Grid3X3 size={16} />
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange("list")}
            className={`flex h-9 w-10 items-center justify-center border-l ${viewMode === "list" ? "bg-slate-700 text-white" : "bg-white text-slate-700"}`}
            title="List view"
          >
            <List size={18} />
          </button>
        </div>
        <Button type="button" onClick={onAddFolder} className="h-9 bg-blue-600 text-white hover:bg-blue-700">
          <FolderPlus size={16} />
          Add Folder
        </Button>

        <Button type="button" onClick={onUpload} className="h-9 bg-green-600 text-white hover:bg-green-700">
          <Upload size={16} />
          Upload
        </Button>
      </div>
    </div>
  );
}
