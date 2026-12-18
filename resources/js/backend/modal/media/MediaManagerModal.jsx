import debounce from "lodash.debounce";
import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";

import api from "@backend/api/axios";
import { useAuth } from "@backend/contexts/AuthContext";
import { useSiteSetting } from "@backend/helpers/SiteSettings";
import useCan from "@backend/hooks/useCan";
import { AppModal } from "@backend/modal/AppModal";
import MediaPickerBreadcrumbs from "@backend/modal/media/components/MediaPickerBreadcrumbs";
import MediaPickerBulkActions from "@backend/modal/media/components/MediaPickerBulkActions";
import MediaPickerGrid from "@backend/modal/media/components/MediaPickerGrid";
import MediaPickerToolbar from "@backend/modal/media/components/MediaPickerToolbar";
import { flattenFolderTree } from "@backend/modal/media/components/mediaPickerUtils";
import MediaPreviewModal from "@backend/modal/media/components/MediaPreviewModal";
import MediaUploadDropzone from "@backend/modal/media/components/MediaUploadDropzone";
import MediaUploadQueue from "@backend/modal/media/components/MediaUploadQueue";
import { validateUploadFile } from "@backend/modal/media/components/mediaUploadRules";
import { toastNotify } from "@backend/utils/toast";
const perPage = 12;

const mergeById = (currentItems, nextItems) => {
    const existingIds = new Set(currentItems.map((item) => item.id));

    return [
        ...currentItems,
        ...nextItems.filter((item) => !existingIds.has(item.id)),
    ];
};

const normalizeFolderName = (name = "") =>
    String(name || "")
        .trim()
        .toLowerCase()
        .replace(/\\/g, "/")
        .replace(/\s*\/\s*/g, "/");

const findFolderIdByName = (folderOptions = [], folderName = "") => {
    const normalizedFolderName = normalizeFolderName(folderName);

    if (!normalizedFolderName) {
        return null;
    }

    const exactFolder = folderOptions.find(
        (item) => normalizeFolderName(item.label) === normalizedFolderName
    );

    if (exactFolder) {
        return exactFolder.id;
    }

    const folder = folderOptions.find(
        (item) => normalizeFolderName(item.label).split("/").pop() === normalizedFolderName
    );

    return folder?.id || null;
};

export const MediaLibraryModal = ({
    isOpen,
    onClose,
    onSelect,
    initialFolderId = null,
    initialFolderName = "",
    multiSelect = false,
    multiUpload = false,
    paginate = "button",
    fileType = "image",
    showFileTypeFilter = true,
    returnObject = false,
    allowManage = false,
    currentUser = null,
    canDeleteAllMedia = false,
    canDeleteOwnMedia = false,
    listMedia,
    uploadFile,
    uploadSettings,
    // A host app without media folders (the partner portal, see api/axios) turns them off.
    foldersEnabled = globalThis.__GOFLY_BACKEND_API__?.mediaFolders !== false,
    showOwnerFilter = true,
    showSortFilter = true,
}) => {
    const user = currentUser;
    const siteUploadSettings = useSiteSetting("media_settings.upload");
    const media_settings = uploadSettings || siteUploadSettings || {};

    const [images, setImages] = useState([]);
    const [folders, setFolders] = useState([]);
    const [folderTree, setFolderTree] = useState([]);
    const [breadcrumbs, setBreadcrumbs] = useState([]);
    const [currentFolderId, setCurrentFolderId] = useState(null);
    const [renamingFolderId, setRenamingFolderId] = useState(null);
    const [renameValue, setRenameValue] = useState("");
    const [selectedImage, setSelectedImage] = useState(null);
    const [previewImage, setPreviewImage] = useState(null);
    const [selectedImages, setSelectedImages] = useState([]);
    const [selectedMediaItems, setSelectedMediaItems] = useState([]);
    const [selectedFolders, setSelectedFolders] = useState([]);
    const [uploadQueue, setUploadQueue] = useState([]);
    const [page, setPage] = useState(1);
    const [hasMore, setHasMore] = useState(true);
    const [loading, setLoading] = useState(false);
    const [search, setSearch] = useState("");
    const [sortBy, setSortBy] = useState("newest");
    const [ownerScope, setOwnerScope] = useState("all");
    const [selectedFileType, setSelectedFileType] = useState(fileType);
    const [totalImages, setTotalImages] = useState(0);
    const fileInputRef = useRef(null);
    const renameInputRef = useRef(null);
    const bottomRef = useRef(null);
    const observerRef = useRef(null);
    const fetchImagesRef = useRef(null);
    const imageRequestRef = useRef(null);
    const nextCursorRef = useRef(null);
    const cancelTokens = useRef({});

    const [copied, setCopied] = useState(false);
    const folderOptions = useMemo(() => flattenFolderTree(folderTree), [folderTree]);

    // Fetch Images
    const fetchImages = useCallback(async (reset = false) => {
        if (imageRequestRef.current && !reset) return;
        imageRequestRef.current?.abort();
        const controller = new AbortController();
        imageRequestRef.current = controller;
        setLoading(true);
        try {
            const options = {
                signal: controller.signal,
                params: {
                    page: reset ? 1 : page,
                    perPage,
                    search,
                    sortBy,
                    owner_scope: ownerScope,
                    file_type: selectedFileType !== "all" ? selectedFileType : undefined,
                    folder_id: currentFolderId || undefined,
                    ...(listMedia ? { cursor: reset ? null : nextCursorRef.current } : {}),
                }
            };
            const res = listMedia ? await listMedia(options) : await api.get("/media", options);
            if (controller.signal.aborted) return;
            nextCursorRef.current = res.data.next_cursor || null;
            const newImages = res.data.images || [];
            const newFolders = res.data.folders || [];

            setFolders((prev) => reset ? newFolders : mergeById(prev, newFolders));
            setBreadcrumbs(res.data.breadcrumbs || []);
            setImages((prev) => reset ? newImages : mergeById(prev, newImages));
            setHasMore(res.data.hasMore);
            setPage(prev => reset ? 2 : prev + 1);
            setTotalImages(res.data.total);
        } catch {
            if (!controller.signal.aborted) toastNotify.error("Failed to fetch images");
        } finally {
            if (imageRequestRef.current === controller) {
                imageRequestRef.current = null;
                setLoading(false);
            }
        }
    }, [page, search, sortBy, ownerScope, selectedFileType, currentFolderId, listMedia]);

    useEffect(() => {
        fetchImagesRef.current = fetchImages;
    }, [fetchImages]);

    useEffect(() => {
        if (!isOpen) imageRequestRef.current?.abort();
        return () => imageRequestRef.current?.abort();
    }, [isOpen]);

    const fetchFolderTree = useCallback(async () => {
        if (!foldersEnabled) return;
        try {
            const res = await api.get("/media/folders/tree");
            setFolderTree(res.data?.folders || []);
        } catch {
            toastNotify.error("Failed to fetch folders");
        }
    }, [foldersEnabled]);

    useEffect(() => {
        if (!isOpen) return;
        setImages([]);
        setFolders([]);
        setFolderTree([]);
        setBreadcrumbs([]);
        setCurrentFolderId(null);
        setPage(1);
        setSelectedImage(null);
        setPreviewImage(null);
        setSelectedImages([]);
        setSelectedMediaItems([]);
        setSelectedFolders([]);
        setTotalImages(0);
        setSelectedFileType(fileType);
        fetchFolderTree();
    }, [isOpen, fileType, fetchFolderTree]);

    useEffect(() => {
        if (!isOpen) return;

        if (initialFolderId) {
            setCurrentFolderId(Number(initialFolderId));
            return;
        }

        const targetFolderId = findFolderIdByName(folderOptions, initialFolderName);

        if (targetFolderId) {
            setCurrentFolderId(targetFolderId);
        }
    }, [isOpen, initialFolderId, initialFolderName, folderOptions]);

    useEffect(() => {
        if (!isOpen) return;
        setImages([]);
        setFolders([]);
        setSelectedImage(null);
        setPreviewImage(null);
        setSelectedFolders([]);
        setRenamingFolderId(null);
        setRenameValue("");
        setPage(1);
        fetchImagesRef.current?.(true);
    }, [isOpen, currentFolderId, selectedFileType, sortBy, search, ownerScope]);

    useEffect(() => {
        if (renamingFolderId && renameInputRef.current) {
            renameInputRef.current.focus();
            renameInputRef.current.select();
        }
    }, [renamingFolderId]);

    useEffect(()=>{
        if (!isOpen || paginate !== "scroll" || !hasMore) return;
        observerRef.current = new IntersectionObserver(entries=>{
        if(entries[0].isIntersecting) fetchImages();
        });
        if(bottomRef.current) observerRef.current.observe(bottomRef.current);
        return ()=> observerRef.current?.disconnect();
    }, [isOpen, paginate, hasMore, fetchImages]);

    const handleSearch = useMemo(() => debounce((value)=>{
        setSearch(value);
        setPage(1);
    }, 500), []);

    useEffect(() => {
        if (!isOpen) handleSearch.cancel();
        return () => handleSearch.cancel();
    }, [isOpen, handleSearch]);

    const handleFiles = (files) => {
        const fileArray = Array.from(files || []);

        const validFiles = [];

        fileArray.forEach((file, idx) => {
            const validationMessage = validateUploadFile(file, selectedFileType, media_settings);

            if (validationMessage) {
                toastNotify.error(validationMessage);
                return;
            }

            const id = `${file.name}-${Date.now()}-${idx}`;

            // Add to valid files
            validFiles.push({ file, id, progress: 0, status: "pending" });
        });

        if (!validFiles.length) return;

        setUploadQueue(prev => [...prev, ...validFiles]);

        // Start uploading after preview
        validFiles.forEach(f => uploadSingleFile(f));
    };

    const uploadSingleFile = async(fileObj)=>{
        const {file,id} = fileObj;
        try{
        const formData = new FormData();
        formData.append("files[]",file);
        if (currentFolderId) {
            formData.append("folder_id", currentFolderId);
        } else if (String(initialFolderName).trim()) {
            formData.append("folder_name", String(initialFolderName).trim());
        }
        formData.append("file_type", selectedFileType);
        formData.append("library_visible", "1");
        const controller = new AbortController();
        cancelTokens.current[id] = controller;

        setUploadQueue(prev=>prev.map(f=>f.id===id?{...f,status:"uploading"}:f));

        const uploadOptions = {
            headers: {'Content-Type':'multipart/form-data'},
            signal:controller.signal,
            onUploadProgress:e=>{
            const progress = Math.round((e.loaded/e.total)*100);
            setUploadQueue(prev=>prev.map(f=>f.id===id?{...f,progress}:f));
            }
        };
        const res = uploadFile
            ? { data: [{ image: await uploadFile(file, selectedFileType, uploadOptions) }] }
            : await api.post("/media", formData, uploadOptions);
        if (controller.signal.aborted) return;
        if(res.data && res.data[0]){
            setUploadQueue(prev=>prev.filter(f=>f.id!==id));
            setImages(prev=>[res.data[0].image,...prev]);
            if (!currentFolderId && res.data[0].image?.folder_id) {
                setCurrentFolderId(Number(res.data[0].image.folder_id));
                fetchFolderTree();
            }
        }

        }catch(err){
            if(err.name==="CanceledError"){
                toastNotify.info(`Upload canceled: ${file.name}`);
            }else{
                setUploadQueue(prev=>prev.map(f=>f.id===id?{...f,status:"error",msg:err.response?.data?.message || 'upload failed'}:f));
                toastNotify.error(err.response?.data?.message || 'upload failed');
            }
        }
    };

    const cancelUpload = (id)=>{
        cancelTokens.current[id]?.abort();
        setUploadQueue(prev=>prev.filter(f=>f.id!==id));
    };

    const deleteImage = async(id)=>{
        if(!confirm("Delete this image?")) return;
        try{
        await api.delete(`/media/delete/${id}`);
        setImages(prev=>prev.filter(img=>img.id!==id));
        setSelectedImages(prev=>prev.filter(i=>i!==id));
        if(selectedImage?.id===id) setSelectedImage(null);
        if(previewImage?.id===id) setPreviewImage(null);
        toastNotify.success("Deleted");
        }catch{
        toastNotify.error("Delete failed");
        }
    };

    const openFolder = (folderId) => {
        setCurrentFolderId(folderId);
    };

    const toggleFolderSelection = (folderId) => {
        setSelectedFolders(prev => prev.includes(folderId) ? prev.filter(id => id !== folderId) : [...prev, folderId]);
    };

    const toggleImageSelection = (img) => {
        if (!multiSelect) {
            const isSelected = selectedImages.includes(img.id);
            setSelectedImage(isSelected ? null : img);
            setSelectedImages(isSelected ? [] : [img.id]);
            setSelectedMediaItems(isSelected ? [] : [img]);
            return;
        }

        setSelectedImages(prev => prev.includes(img.id) ? prev.filter(id => id !== img.id) : [...prev, img.id]);
        setSelectedMediaItems(prev => (
            prev.some((item) => item.id === img.id)
                ? prev.filter((item) => item.id !== img.id)
                : [...prev, img]
        ));
    };

    const openImagePreview = (img) => {
        setSelectedImage(img);
        setPreviewImage(img);
    };

    const startRenameFolder = (folder) => {
        setRenamingFolderId(folder.id);
        setRenameValue(folder.name);
    };

    const handleFolderChange = (event) => {
        const folderId = event.target.value ? Number(event.target.value) : null;
        openFolder(folderId);
    };

    const createFolder = async (parentId = currentFolderId) => {
        try {
            const res = await api.post("/media/folders", {
                name: "New Folder",
                parent_id: parentId,
            });
            const folder = res.data?.folder;

            if (folder) {
                if (parentId === currentFolderId) {
                    setFolders(prev => [folder, ...prev]);
                    setRenamingFolderId(folder.id);
                    setRenameValue(folder.name);
                }
                await fetchFolderTree();
            }
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Failed to create folder");
        }
    };

    const finishRename = async (folder) => {
        const nextName = renameValue.trim();
        setRenamingFolderId(null);

        if (!nextName || nextName === folder.name) {
            setRenameValue("");
            return;
        }

        try {
            const res = await api.put(`/media/folders/${folder.id}`, { name: nextName });
            const updatedFolder = res.data?.folder;
            setFolders(prev => prev.map(item => item.id === folder.id ? updatedFolder : item));
            fetchFolderTree();
            toastNotify.success("Folder renamed");
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Failed to rename folder");
        } finally {
            setRenameValue("");
        }
    };

    const deleteFolder = async (folder) => {
        if(!confirm(`Delete folder "${folder.name}"?`)) return;

        try {
            await api.delete(`/media/folders/${folder.id}`);
            setFolders(prev => prev.filter(item => item.id !== folder.id));
            setSelectedFolders(prev => prev.filter(id => id !== folder.id));
            await fetchFolderTree();
            toastNotify.success("Folder deleted");
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Failed to delete folder");
        }
    };



    const copyToClipboard = (text) => {

        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(text).then(() => {
                showCopied();
            }).catch(() => fallbackCopy(text));
        } else {
            fallbackCopy(text);
        }
    };

    const fallbackCopy = (text) => {
        const textarea = document.createElement("textarea");
        textarea.value = text;
        textarea.style.position = "fixed";
        textarea.style.left = "-999999px";
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();

        try {
            document.execCommand("copy");
            showCopied();
        } catch (err) {
            console.warn("Clipboard copy fallback failed", err);
        }

        document.body.removeChild(textarea);
    };

    const showCopied = () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const formatSelection = (selection) => {
        const items = (Array.isArray(selection) ? selection : [selection])
            .filter((item) => Boolean(item?.url));

        if (returnObject) {
            return multiSelect ? items : items[0] || null;
        }

        const urls = items.map((item) => item?.url).filter(Boolean);
        return multiSelect ? urls : urls[0] || "";
    };

    const handleSelect = (selection) => {
        const formattedSelection = formatSelection(selection);
        const hasSelection = multiSelect
            ? formattedSelection.length > 0
            : Boolean(formattedSelection);

        if (!hasSelection) return;

        onSelect(formattedSelection);
        onClose();
    };

    const clearSelectedMedia = () => {
        setSelectedImages([]);
        setSelectedMediaItems([]);
    };

    if(!isOpen) return null;

    return (
        <>
            <AppModal
                openModal={isOpen}
                onClose={onClose}
                title="Media Library"
                maxWidth="w-[calc(100vw-1rem)] max-w-6xl sm:w-[calc(100vw-2rem)]"
            >
                <div className="flex min-h-0 w-full h-[75vh] overflow-hidden border-t">
                    <div className="flex min-w-0 flex-1 flex-col mt-3">
                        <MediaUploadDropzone
                            fileInputRef={fileInputRef}
                            mediaSettings={media_settings}
                            multiUpload={multiUpload}
                            fileType={selectedFileType}
                            onFiles={handleFiles}
                        />

                        <MediaUploadQueue uploadQueue={uploadQueue} onCancel={cancelUpload} />

                        <MediaPickerToolbar
                            currentFolderId={currentFolderId}
                            folderOptions={folderOptions}
                            sortBy={sortBy}
                            ownerScope={ownerScope}
                            fileType={selectedFileType}
                            showFileTypeFilter={showFileTypeFilter && fileType === "all"}
                            showFolders={foldersEnabled}
                            showOwnerFilter={showOwnerFilter}
                            showSortFilter={showSortFilter}
                            onFolderChange={handleFolderChange}
                            onSearchChange={handleSearch}
                            onSortChange={setSortBy}
                            onOwnerScopeChange={(nextScope) => {
                                setOwnerScope(nextScope);
                                setPage(1);
                            }}
                            onFileTypeChange={(nextFileType) => {
                                setSelectedFileType(nextFileType);
                                setPage(1);
                            }}
                            onCreateFolder={createFolder}
                        />

                        <MediaPickerBreadcrumbs breadcrumbs={breadcrumbs} onOpenFolder={openFolder} />

                        <div className="sticky relative top-0 z-20 mb-2 flex min-h-10 flex-wrap items-center justify-between gap-2 bg-white/95 py-2 backdrop-blur">
                            <h3 className="text-sm font-semibold text-gray-700">
                                Previously Uploaded ({folders.length + images.length}{totalImages != null ? ` of ${totalImages}` : ""})
                            </h3>

                            {selectedImages.length > 0 && (
                                <MediaPickerBulkActions
                                    selectedCount={selectedImages.length}
                                    onClearSelected={clearSelectedMedia}
                                    onSelectSelected={() => {
                                        handleSelect(selectedMediaItems);
                                    }}
                                />
                            )}
                        </div>

                        <MediaPickerGrid
                            folders={folders}
                            images={images}
                            allowManage={allowManage}
                            canDeleteAllMedia={canDeleteAllMedia}
                            canDeleteOwnMedia={canDeleteOwnMedia}
                            currentUserId={user?.id}
                            selectedFolders={selectedFolders}
                            selectedImages={selectedImages}
                            selectedImage={selectedImage}
                            fileType={selectedFileType}
                            multiSelect={multiSelect}
                            loading={loading}
                            hasMore={hasMore}
                            paginate={paginate}
                            bottomRef={bottomRef}
                            renameInputRef={renameInputRef}
                            renamingFolderId={renamingFolderId}
                            renameValue={renameValue}
                            onOpenFolder={openFolder}
                            onToggleFolderSelection={toggleFolderSelection}
                            onCreateFolder={createFolder}
                            onStartRenameFolder={startRenameFolder}
                            onRenameChange={setRenameValue}
                            onFinishRename={finishRename}
                            onCancelRename={() => {
                                setRenamingFolderId(null);
                                setRenameValue("");
                            }}
                            onDeleteFolder={deleteFolder}
                            onToggleImageSelection={toggleImageSelection}
                            onOpenImagePreview={openImagePreview}
                            onSelectImage={handleSelect}
                            onCopyLink={copyToClipboard}
                            onDeleteImage={deleteImage}
                            onLoadMore={() => fetchImages(false)}
                        />
                    </div>
                </div>
            </AppModal>

            <MediaPreviewModal
                image={previewImage}
                copied={copied}
                multiSelect={multiSelect}
                allowManage={allowManage}
                canDeleteAllMedia={canDeleteAllMedia}
                canDeleteOwnMedia={canDeleteOwnMedia}
                currentUserId={user?.id}
                onClose={() => setPreviewImage(null)}
                onCopyLink={copyToClipboard}
                onDelete={deleteImage}
                onSelect={handleSelect}
                onAddToSelection={(image) => {
                    setSelectedImages((prev) => prev.includes(image.id) ? prev : [...prev, image.id]);
                    setSelectedMediaItems((prev) => (
                        prev.some((item) => item.id === image.id) ? prev : [...prev, image]
                    ));
                    setPreviewImage(null);
                }}
            />
        </>
    );
};

const MediaManagerModal = (props) => {
    const { user } = useAuth();
    const can = useCan();
    return <MediaLibraryModal {...props} currentUser={user}
        canDeleteAllMedia={can("media-delete_all")}
        canDeleteOwnMedia={can("media-delete_own")} />;
};

export default React.memo(MediaManagerModal);
