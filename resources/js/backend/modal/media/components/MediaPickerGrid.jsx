import { Loader } from "lucide-react";
import React from "react";

import MediaFolderCard from "./MediaFolderCard";
import MediaImageCard from "./MediaImageCard";

const MediaPickerGrid = ({
    folders,
    images,
    allowManage = false,
    canDeleteAllMedia = false,
    canDeleteOwnMedia = false,
    currentUserId = null,
    selectedFolders,
    selectedImages,
    selectedImage,
    fileType = "all",
    multiSelect,
    loading,
    hasMore,
    paginate,
    bottomRef,
    renameInputRef,
    renamingFolderId,
    renameValue,
    onOpenFolder,
    onToggleFolderSelection,
    onCreateFolder,
    onStartRenameFolder,
    onRenameChange,
    onFinishRename,
    onCancelRename,
    onDeleteFolder,
    onToggleImageSelection,
    onOpenImagePreview,
    onSelectImage,
    onCopyLink,
    onDeleteImage,
    onLoadMore,
}) => {
    const isEmpty = !loading && folders.length === 0 && images.length === 0;

    return (
        <div className="flex-1 overflow-y-auto px-2 pb-4 min-h-30">
            <div className="grid grid-cols-[repeat(auto-fill,135px)] justify-start gap-3">
                {folders.map((folder) => (
                    <MediaFolderCard
                        key={`folder-${folder.id}`}
                        folder={folder}
                        fileType={fileType}
                        isSelected={selectedFolders.includes(folder.id)}
                        isRenaming={renamingFolderId === folder.id}
                        renameValue={renameValue}
                        renameInputRef={renameInputRef}
                        onOpen={onOpenFolder}
                        onToggleSelect={onToggleFolderSelection}
                        onCreateSubfolder={onCreateFolder}
                        onStartRename={onStartRenameFolder}
                        onRenameChange={onRenameChange}
                        onFinishRename={onFinishRename}
                        onCancelRename={onCancelRename}
                        onDelete={onDeleteFolder}
                        allowManage={allowManage}
                    />
                ))}
                {images.map((image) => (
                    <MediaImageCard
                        key={image.id}
                        image={image}
                        isSelected={multiSelect ? selectedImages.includes(image.id) : selectedImage?.id === image.id}
                        multiSelect={multiSelect}
                        onToggleSelect={onToggleImageSelection}
                        onOpenPreview={onOpenImagePreview}
                        onSelect={onSelectImage}
                        onCopyLink={onCopyLink}
                        onDelete={onDeleteImage}
                        allowManage={allowManage}
                        canDeleteAllMedia={canDeleteAllMedia}
                        canDeleteOwnMedia={canDeleteOwnMedia}
                        currentUserId={currentUserId}
                    />
                ))}
                {isEmpty && <div className="col-span-full mt-20 text-center text-gray-400">No images found</div>}
            </div>

            {loading && (
                <div className="text-center py-4">
                    <Loader className="animate-spin mx-auto" />
                </div>
            )}

            {paginate === "button" && hasMore && !loading && (
                <div className="text-center mt-2">
                    <button
                        type="button"
                        onClick={onLoadMore}
                        className="bg-blue-600 text-white px-3 py-1 rounded hover:bg-blue-700 transition"
                    >
                        Load More
                    </button>
                </div>
            )}

            {paginate === "scroll" && <div ref={bottomRef} className="h-10" />}
        </div>
    );
};

export default React.memo(MediaPickerGrid);
