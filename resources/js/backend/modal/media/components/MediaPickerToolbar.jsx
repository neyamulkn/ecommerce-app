import { Folder, FolderPlus } from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";

import DataTableFilters from "@backend/components/table/DataTableFilters";

const mediaSelectClassName =
    "h-10 rounded-lg border border-slate-200 bg-white py-2 pl-3 text-sm font-medium text-slate-700 shadow-sm outline-none transition hover:border-slate-300 focus:border-blue-500 focus:ring-4 focus:ring-blue-50";

const MediaPickerToolbar = ({
    currentFolderId,
    folderOptions,
    ownerScope = "all",
    sortBy,
    fileType = "all",
    showFileTypeFilter = false,
    showFolders = true,
    showOwnerFilter = true,
    showSortFilter = true,
    onFolderChange,
    onSearchChange,
    onOwnerScopeChange,
    onSortChange,
    onFileTypeChange,
    onCreateFolder,
}) => {
    const [filters, setFilters] = useState({
        file_type: fileType,
        owner_scope: ownerScope,
        search: "",
        sort_by: sortBy,
    });
    const filterFields = useMemo(
        () => [
            {
                name: "search",
                type: "search",
                placeholder: "Search files...",
                showInToolbar: true,
                toolbarClassName: "sm:w-72",
            },
            ...(showOwnerFilter ? [{
                name: "owner_scope",
                type: "select",
                label: "Owner",
                inputClassName: mediaSelectClassName,
                options: [
                    { label: "All files", value: "all" },
                    { label: "My uploads", value: "mine" },
                ],
                showInToolbar: true,
                toolbarClassName: "sm:w-35",
            }] : []),
            ...(showFileTypeFilter
                ? [
                      {
                          name: "file_type",
                          type: "select",
                          label: "File type",
                          inputClassName: mediaSelectClassName,
                          options: [
                              { label: "All files", value: "all" },
                              { label: "Images", value: "image" },
                              { label: "Videos", value: "video" },
                              { label: "Audio", value: "audio" },
                              { label: "Documents", value: "document" },
                              { label: "Archives", value: "archive" },
                              { label: "SVG", value: "svg" },
                          ],
                      },
                  ]
                : []),
            ...(showSortFilter ? [{
                name: "sort_by",
                type: "select",
                label: "Sort by",
                inputClassName: mediaSelectClassName,
                options: [
                    { label: "Newest", value: "newest" },
                    { label: "Oldest", value: "oldest" },
                    { label: "Largest", value: "largest" },
                    { label: "Smallest", value: "smallest" },
                ],
            }] : []),
        ],
        [showFileTypeFilter, showOwnerFilter, showSortFilter]
    );

    useEffect(() => {
        setFilters((current) => ({
            ...current,
            file_type: fileType,
            owner_scope: ownerScope,
            sort_by: sortBy,
        }));
    }, [fileType, ownerScope, sortBy]);

    const handleFilterChange = (name, value) => {
        if (name === "search") {
            onSearchChange(value);
        } else if (name === "owner_scope") {
            onOwnerScopeChange(value);
        } else if (name === "file_type") {
            onFileTypeChange(value);
        } else if (name === "sort_by") {
            onSortChange(value);
        }
    };

    return (
        <div className="mb-2 flex flex-wrap items-start justify-between gap-2 border-b py-2">
            {showFolders && <label className="group relative min-w-0 flex-1 basis-48 sm:flex-none sm:w-64">
                <span className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-slate-400 group-focus-within:text-blue-600">
                    <Folder size={16} />
                </span>
                <select
                    className="common-input-text h-10 w-full truncate rounded-lg border border-slate-200 bg-white py-2 pl-9 text-sm font-medium text-slate-700 shadow-sm outline-none transition hover:border-slate-300 focus:border-blue-500 focus:ring-4 focus:ring-blue-50"
                    value={currentFolderId || ""}
                    onChange={onFolderChange}
                    title="Choose folder"
                >
                    <option value="">All Media</option>
                    {folderOptions.map((folder) => (
                        <option key={folder.id} value={folder.id}>
                            {folder.label} ({folder.total_files_count})
                        </option>
                    ))}
                </select>
            </label>}
            <div className="min-w-0 flex-1 basis-full sm:basis-auto">
                <DataTableFilters
                    fields={filterFields}
                    filters={filters}
                    setFilters={setFilters}
                    manual={false}
                    onChange={handleFilterChange}
                    variant="dropdown"
                    className="border-0 p-0 shadow-none"
                    actionsClassName="hidden"
                />
            </div>
            {showFolders && <button
                type="button"
                onClick={() => onCreateFolder()}
                className="flex items-center justify-center gap-1 rounded bg-blue-600 px-3 py-2 text-sm text-white hover:bg-blue-700 cursor-pointer"
            >
                <FolderPlus size={16} />
                New Folder
            </button>}
        </div>
    );
};

export default React.memo(MediaPickerToolbar);
