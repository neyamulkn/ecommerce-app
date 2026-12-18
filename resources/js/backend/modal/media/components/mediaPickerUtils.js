export const flattenFolderTree = (nodes = [], path = []) => {
    return nodes.flatMap((folder) => {
        const labelParts = [...path, folder.name];

        return [
            {
                id: folder.id,
                label: labelParts.join(" / "),
                total_files_count: folder.total_files_count || folder.file_count || 0,
            },
            ...flattenFolderTree(folder.children || [], labelParts),
        ];
    });
};

export const mediaDisplayName = (media) => media?.title || media?.original_name || media?.filename || "Untitled media";
