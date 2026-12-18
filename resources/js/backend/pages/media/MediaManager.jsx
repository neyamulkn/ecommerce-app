import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  pointerWithin,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  Archive,
  File,
  FileText,
  FolderInput,
  Image as ImageIcon,
  Loader,
  Music,
  Video,
} from "lucide-react";
import React, { useEffect, useMemo, useRef, useState } from "react";

import api from "@backend/api/axios";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { toastNotify } from "@backend/utils/toast";

import BulkActionBar from "./components/BulkActionBar";
import MediaBreadcrumbs from "./components/MediaBreadcrumbs";
import MediaFilters, { defaultFilters } from "./components/MediaFilters";
import MediaGrid from "./components/MediaGrid";
import MediaInfoModal from "./components/MediaInfoModal";
import MediaList from "./components/MediaList";
import MediaPagination from "./components/MediaPagination";
import MediaSidebar from "./components/MediaSidebar";
import MediaStatsCards from "./components/MediaStatsCards";
import MediaToolbar from "./components/MediaToolbar";
import MoveMediaModal from "./components/MoveMediaModal";
import MoveStorageModal from "./components/MoveStorageModal";
import UploadMediaModal from "./components/UploadMediaModal";

const defaultMeta = {
  currentPage: 1,
  lastPage: 1,
  total: 0,
  from: 0,
  to: 0,
};

export default function MediaManager() {
  const [folders, setFolders] = useState([]);
  const [folderTree, setFolderTree] = useState([]);
  const [expandedFolderIds, setExpandedFolderIds] = useState([]);
  const [images, setImages] = useState([]);
  const [breadcrumbs, setBreadcrumbs] = useState([]);
  const [currentFolderId, setCurrentFolderId] = useState(null);
  const [searchInput, setSearchInput] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [filters, setFilters] = useState(defaultFilters);
  const [sortBy, setSortBy] = useState("newest");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(24);
  const [meta, setMeta] = useState(defaultMeta);
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState("grid");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [renamingFolderId, setRenamingFolderId] = useState(null);
  const [renamingSource, setRenamingSource] = useState(null);
  const [activities, setActivities] = useState(null);
  const [renameValue, setRenameValue] = useState("");
  const [renamingImageId, setRenamingImageId] = useState(null);
  const [imageRenameValue, setImageRenameValue] = useState("");
  const [selectedFolders, setSelectedFolders] = useState([]);
  const [selectedImages, setSelectedImages] = useState([]);
  const [infoImage, setInfoImage] = useState(null);
  const [moveOpen, setMoveOpen] = useState(false);
  const [storageMoveOpen, setStorageMoveOpen] = useState(false);
  const [storageMoveSaving, setStorageMoveSaving] = useState(false);
  const [stats, setStats] = useState(null);
  const [activeStorageProfileId, setActiveStorageProfileId] = useState(null);
  const [storageProfiles, setStorageProfiles] = useState([]);
  const [dragPayload, setDragPayload] = useState(null);
  const [dragOverFolderId, setDragOverFolderId] = useState(null);
  const [dragInvalidFolderId, setDragInvalidFolderId] = useState(null);
  const renameInputRef = useRef(null);
  const imageRenameInputRef = useRef(null);
  const selectAllListRef = useRef(null);
  const dragPayloadRef = useRef(null);
  const dragExpandTimeoutRef = useRef(null);
  const confirmModal = useConfirmAlertModalHook();
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 160, tolerance: 6 },
    }),
  );

  const fetchFolderTree = async () => {
    try {
      const response = await api.get("/media/folders/tree");
      setFolderTree(response.data?.folders || []);
    } catch (error) {
      console.error(error);
      toastNotify.error("Failed to load folder tree");
    }
  };

  const fetchActivity = async () => {
    try {
      const response = await api.get("/media/activity");
      setActivities(response.data?.activities || []);
    } catch (error) {
      console.error(error);
    }
  };

  const fetchStats = async () => {
    try {
      const response = await api.get("/media/stats");
      setStats(response.data || null);
    } catch (error) {
      console.error(error);
    }
  };

  const fetchMedia = async (nextPage = page) => {
    setLoading(true);

    try {
      const response = await api.get("/media", {
        params: {
          folder_id: currentFolderId || undefined,
          page: nextPage,
          perPage,
          search: searchTerm || undefined,
          sortBy,
          file_type: filters.file_type !== "all" ? filters.file_type : undefined,
          alt_status: filters.alt_status !== "all" ? filters.alt_status : undefined,
          favorite_status: filters.favorite_status !== "all" ? filters.favorite_status : undefined,
          trash_status: filters.trash_status !== "active" ? filters.trash_status : undefined,
          duplicate_status: filters.duplicate_status !== "all" ? filters.duplicate_status : undefined,
          date_from: filters.date_from || undefined,
          date_to: filters.date_to || undefined,
          min_size_kb: filters.min_size_kb || undefined,
          max_size_kb: filters.max_size_kb || undefined,
        },
      });

      setFolders(response.data?.folders || []);
      setImages(response.data?.images || []);
      setBreadcrumbs(response.data?.breadcrumbs || []);
      setMeta({
        currentPage: response.data?.currentPage || nextPage,
        lastPage: response.data?.lastPage || 1,
        total: response.data?.total || 0,
        from: response.data?.from || 0,
        to: response.data?.to || 0,
      });
      setActiveStorageProfileId(response.data?.active_storage_profile_id || null);
      setStorageProfiles(response.data?.storage_profiles || []);
      setPage(response.data?.currentPage || nextPage);
      setSelectedFolders([]);
      setSelectedImages([]);
    } catch (error) {
      console.error(error);
      toastNotify.error("Failed to load media");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMedia(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentFolderId, page, perPage, searchTerm, sortBy, filters]);

  useEffect(() => {
    const loadSecondaryData = () => {
      fetchFolderTree();
      fetchStats();
    };

    if (typeof window.requestIdleCallback === "function") {
      const idleCallbackId = window.requestIdleCallback(loadSecondaryData, { timeout: 1200 });

      return () => window.cancelIdleCallback(idleCallbackId);
    }

    const timeoutId = window.setTimeout(loadSecondaryData, 200);

    return () => window.clearTimeout(timeoutId);
  }, []);

  useEffect(() => {
    if (renamingFolderId && renamingSource === "content" && renameInputRef.current) {
      renameInputRef.current.focus();
      renameInputRef.current.select();
    }
  }, [renamingFolderId, renamingSource]);

  useEffect(() => {
    if (renamingImageId && imageRenameInputRef.current) {
      imageRenameInputRef.current.focus();
      imageRenameInputRef.current.select();
    }
  }, [renamingImageId]);

  useEffect(() => {
    const breadcrumbIds = breadcrumbs.map((item) => item.id);

    if (breadcrumbIds.length) {
      setExpandedFolderIds((prev) => Array.from(new Set([...prev, ...breadcrumbIds])));
    }
  }, [breadcrumbs]);

  const visibleFolderIds = useMemo(() => folders.map((folder) => folder.id), [folders]);
  const visibleImageIds = useMemo(() => images.map((image) => image.id), [images]);
  const visibleFolderIdSet = useMemo(() => new Set(visibleFolderIds), [visibleFolderIds]);
  const visibleImageIdSet = useMemo(() => new Set(visibleImageIds), [visibleImageIds]);
  const selectedFolderSet = useMemo(() => new Set(selectedFolders), [selectedFolders]);
  const selectedImageSet = useMemo(() => new Set(selectedImages), [selectedImages]);
  const selectedStorageFiles = useMemo(
    () => images.filter((image) => selectedImageSet.has(image.id)),
    [images, selectedImageSet],
  );
  const canMoveSelectionStorage = (selectedImages.length > 0 || selectedFolders.length > 0)
    && storageProfiles.length > 1;
  const dragFolderSet = useMemo(() => new Set(dragPayload?.folder_ids || []), [dragPayload]);
  const dragImageSet = useMemo(() => new Set(dragPayload?.image_ids || []), [dragPayload]);
  const visibleItemCount = visibleFolderIds.length + visibleImageIds.length;
  const selectedVisibleFolderCount = selectedFolders.filter((id) => visibleFolderIdSet.has(id)).length;
  const selectedVisibleImageCount = selectedImages.filter((id) => visibleImageIdSet.has(id)).length;
  const selectedVisibleCount = selectedVisibleFolderCount + selectedVisibleImageCount;
  const allVisibleSelected = visibleItemCount > 0 && selectedVisibleCount === visibleItemCount;
  const someVisibleSelected = selectedVisibleCount > 0 && selectedVisibleCount < visibleItemCount;

  useEffect(() => {
    if (selectAllListRef.current) {
      selectAllListRef.current.indeterminate = someVisibleSelected;
    }
  }, [someVisibleSelected]);

  const handleSearchSubmit = (event) => {
    event.preventDefault();
    setSearchTerm(searchInput.trim());
    setPage(1);
  };

  const updateFilters = (nextFilters) => {
    setFilters(nextFilters);
    setPage(1);
  };

  const resetFilters = () => {
    setFilters(defaultFilters);
    setPage(1);
  };

  const resetAllFilters = () => {
        resetFilters();
        openFolder(null);
  }

  const openFolder = (folderId) => {
    setCurrentFolderId(folderId);
    setSearchInput("");
    setSearchTerm("");
    setPage(1);
    setSelectedFolders([]);
    setSelectedImages([]);
  };

  const toggleTreeFolder = (folderId) => {
    setExpandedFolderIds((prev) => (
      prev.includes(folderId)
        ? prev.filter((id) => id !== folderId)
        : [...prev, folderId]
    ));
  };

  const startRename = (folder, source = "content") => {
    setSelectedFolders([]);
    setRenamingFolderId(folder.id);
    setRenamingSource(source);
    setRenameValue(folder.name);
  };

  const toggleFolderSelection = (folderId) => {
    setSelectedFolders((prev) => (
      selectedFolderSet.has(folderId)
        ? prev.filter((id) => id !== folderId)
        : [...prev, folderId]
    ));
  };

  const toggleImageSelection = (imageId) => {
    setSelectedImages((prev) => (
      selectedImageSet.has(imageId)
        ? prev.filter((id) => id !== imageId)
        : [...prev, imageId]
    ));
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedFolders((prev) => prev.filter((id) => !visibleFolderIdSet.has(id)));
      setSelectedImages((prev) => prev.filter((id) => !visibleImageIdSet.has(id)));
      return;
    }

    setSelectedFolders((prev) => Array.from(new Set([...prev, ...visibleFolderIds])));
    setSelectedImages((prev) => Array.from(new Set([...prev, ...visibleImageIds])));
  };

  const cancelRename = () => {
    setRenamingFolderId(null);
    setRenamingSource(null);
    setRenameValue("");
  };

  const mediaDisplayName = (media) => media?.title || media?.original_name || media?.filename || "Untitled media";

  const startImageRename = (image) => {
    setRenamingFolderId(null);
    setRenamingSource(null);
    setRenameValue("");
    setRenamingImageId(image.id);
    setImageRenameValue(mediaDisplayName(image));
  };

  const cancelImageRename = () => {
    setRenamingImageId(null);
    setImageRenameValue("");
  };

  const finishImageRename = async (image) => {
    if (renamingImageId !== image.id) return;

    const nextTitle = imageRenameValue.trim();
    setRenamingImageId(null);

    if (!nextTitle || nextTitle === mediaDisplayName(image)) {
      setImageRenameValue("");
      return;
    }

    try {
      const response = await api.put(`/media/update/${image.id}`, { title: nextTitle });
      const updatedImage = response.data?.image;

      if (updatedImage) {
        setImages((prev) => prev.map((item) => (
          item.id === updatedImage.id ? updatedImage : item
        )));
        setInfoImage((prev) => (prev?.id === updatedImage.id ? updatedImage : prev));
      }

      toastNotify.success("File renamed");
    } catch (error) {
      console.error(error);
      toastNotify.error(error.response?.data?.message || "Failed to rename file");
    } finally {
      setImageRenameValue("");
    }
  };

  const createFolder = async (parentId = currentFolderId, source = "content") => {
    try {
      const response = await api.post("/media/folders", {
        name: "New Folder",
        parent_id: parentId,
      });
      const folder = response.data?.folder;

      if (folder) {
        if (parentId === currentFolderId) {
          setFolders((prev) => [folder, ...prev]);
        }
        await fetchFolderTree();
        await fetchStats();
        setExpandedFolderIds((prev) => Array.from(new Set([...prev, ...(parentId ? [parentId] : [])])));
        setRenamingFolderId(folder.id);
        setRenamingSource(source);
        setRenameValue(folder.name);
      }
    } catch (error) {
      console.error(error);
      toastNotify.error(error.response?.data?.message || "Failed to create folder");
    }
  };

  const finishRename = async (folder) => {
    const nextName = renameValue.trim();
    setRenamingFolderId(null);
    setRenamingSource(null);

    if (!nextName || nextName === folder.name) {
      setRenameValue("");
      return;
    }

    try {
      const response = await api.put(`/media/folders/${folder.id}`, { name: nextName });
      const updatedFolder = response.data?.folder;
      setFolders((prev) => prev.map((item) => (
        item.id === folder.id ? updatedFolder : item
      )));
      await fetchFolderTree();
      toastNotify.success("Folder renamed");
    } catch (error) {
      console.error(error);
      toastNotify.error(error.response?.data?.message || "Failed to rename folder");
    } finally {
      setRenameValue("");
    }
  };

  const deleteFolder = async (folder) => {
    const confirmed = await confirmModal.configAlertModal({
      title: "Delete Folder",
      message: `Are you sure you want to delete folder "${folder.name}"?`,
      type: "danger",
      confirmText: "Yes, Delete",
      cancelText: "Cancel",
    });

    if (!confirmed) return;

    try {
      await api.delete(`/media/folders/${folder.id}`);
      setFolders((prev) => prev.filter((item) => item.id !== folder.id));
      await fetchFolderTree();
      await fetchStats();
      toastNotify.success("Folder deleted");
    } catch (error) {
      console.error(error);
      toastNotify.error(error.response?.data?.message || "Failed to delete folder");
    } finally {
      confirmModal.handleAlertClose();
    }
  };

  const deleteImage = async (image) => {
    const confirmed = await confirmModal.configAlertModal({
      title: "Delete File",
      message: `Are you sure you want to delete "${mediaDisplayName(image)}"?`,
      type: "danger",
      confirmText: "Yes, Delete",
      cancelText: "Cancel",
    });

    if (!confirmed) return;

    try {
      await api.delete(`/media/delete/${image.id}`);
      await fetchMedia(page);

      await fetchStats();
      toastNotify.success("File deleted");
    } catch (error) {
      console.error(error);
      toastNotify.error(error.response?.data?.message || "Failed to delete file");
    } finally {
      confirmModal.handleAlertClose();
    }
  };

  const restoreImage = async (image) => {
    try {
      await api.post(`/media/${image.id}/restore`);
      await fetchMedia(page);

      await fetchStats();
      toastNotify.success("File restored");
    } catch (error) {
      console.error(error);
      toastNotify.error(error.response?.data?.message || "Failed to restore file");
    }
  };

  const forceDeleteImage = async (image) => {
    const confirmed = await confirmModal.configAlertModal({
      title: "Permanently Delete File",
      message: `Permanently delete "${mediaDisplayName(image)}"? This cannot be undone.`,
      type: "danger",
      confirmText: "Delete Forever",
      cancelText: "Cancel",
    });

    if (!confirmed) return;

    try {
      await api.delete(`/media/${image.id}/force`);
      await fetchMedia(page);

      await fetchStats();
      toastNotify.success("File permanently deleted");
    } catch (error) {
      console.error(error);
      toastNotify.error(error.response?.data?.message || "Failed to permanently delete file");
    } finally {
      confirmModal.handleAlertClose();
    }
  };

  const toggleFavorite = async (image) => {
    try {
      const response = await api.post(`/media/${image.id}/favorite`);
      const updatedImage = response.data?.image;

      if (updatedImage) {
        setImages((prev) => prev.map((item) => (
          item.id === updatedImage.id ? updatedImage : item
        )));
        setInfoImage((prev) => (prev?.id === updatedImage.id ? updatedImage : prev));
      }

      await fetchStats();
    } catch (error) {
      console.error(error);
      toastNotify.error(error.response?.data?.message || "Failed to update favorite");
    }
  };

  const copyLink = async (url) => {
    try {
      await navigator.clipboard.writeText(url);
      toastNotify.success("Link copied");
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = url;
      textarea.style.position = "fixed";
      textarea.style.left = "-999999px";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      toastNotify.success("Link copied");
    }
  };

  const bulkDeleteSelected = async () => {
    const totalSelected = selectedFolders.length + selectedImages.length;
    const inTrashView = filters.trash_status === "trash";
    if (!totalSelected) return;

    const confirmed = await confirmModal.configAlertModal({
      title: inTrashView ? "Permanently Delete Selected Files" : "Delete Selected Items",
      message: inTrashView
        ? `Permanently delete ${selectedImages.length} selected file${selectedImages.length === 1 ? "" : "s"}? This cannot be undone.`
        : `Are you sure you want to delete ${totalSelected} selected item${totalSelected === 1 ? "" : "s"}?`,
      type: "danger",
      confirmText: inTrashView ? "Delete Forever" : "Yes, Delete",
      cancelText: "Cancel",
    });

    if (!confirmed) return;

    try {
      const imageDeletes = selectedImages.map((id) => (
        inTrashView ? api.delete(`/media/${id}/force`) : api.delete(`/media/delete/${id}`)
      ));
      const folderDeletes = inTrashView ? [] : selectedFolders.map((id) => api.delete(`/media/folders/${id}`));

      await Promise.all([...imageDeletes, ...folderDeletes]);
      setSelectedFolders([]);
      setSelectedImages([]);
      await fetchFolderTree();
      await fetchMedia(page);
      await fetchStats();
      toastNotify.success(inTrashView ? "Selected files permanently deleted" : "Selected items deleted");
    } catch (error) {
      console.error(error);
      toastNotify.error(error.response?.data?.message || (inTrashView ? "Failed to permanently delete selected files" : "Failed to delete selected items"));
      await fetchMedia(page);
    } finally {
      confirmModal.handleAlertClose();
    }
  };

  const bulkRestoreSelected = async () => {
    if (!selectedImages.length) return;

    try {
      await Promise.all(selectedImages.map((id) => api.post(`/media/${id}/restore`)));
      setSelectedImages([]);
      await fetchMedia(page);
      await fetchStats();
      toastNotify.success("Selected files restored");
    } catch (error) {
      console.error(error);
      toastNotify.error(error.response?.data?.message || "Failed to restore selected files");
      await fetchMedia(page);
    }
  };

  const moveSelectedToStorage = async (targetProfileId) => {
    if (!targetProfileId) return;

    setStorageMoveSaving(true);
    try {
      const response = await api.post("/media/storage/move", {
        media_ids: selectedImages,
        folder_ids: selectedFolders,
        target_profile_id: targetProfileId,
      });
      setSelectedImages([]);
      setSelectedFolders([]);
      setStorageMoveOpen(false);
      toastNotify.success(response.data?.message || "Storage move queued");
    } catch (error) {
      console.error(error);
      toastNotify.error(error.response?.data?.message || "Failed to queue storage move");
    } finally {
      setStorageMoveSaving(false);
    }
  };

  const openMoveForFolder = (folder) => {
    setSelectedFolders([folder.id]);
    setSelectedImages([]);
    setMoveOpen(true);
  };

  const openMoveForImage = (image) => {
    setSelectedFolders([]);
    setSelectedImages([image.id]);
    setMoveOpen(true);
  };

  const moveSelected = async (targetFolderId) => {
    try {
      await api.post("/media/move", {
        image_ids: selectedImages,
        folder_ids: selectedFolders,
        target_folder_id: targetFolderId,
      });

      setMoveOpen(false);
      setSelectedFolders([]);
      setSelectedImages([]);
      await fetchFolderTree();
      await fetchMedia(1);
      toastNotify.success("Selected items moved");
    } catch (error) {
      console.error(error);
      toastNotify.error(error.response?.data?.message || "Failed to move selected items");
    }
  };

  const getDragPayload = (type, id) => {
    if (type === "folder") {
      if (selectedFolderSet.has(id)) {
        return {
          image_ids: selectedImages,
          folder_ids: selectedFolders,
        };
      }

      return {
        image_ids: [],
        folder_ids: [id],
      };
    }

    if (selectedImageSet.has(id)) {
      return {
        image_ids: selectedImages,
        folder_ids: selectedFolders,
      };
    }

    return {
      image_ids: [id],
      folder_ids: [],
    };
  };

  const getDragItemCount = (payload) => (
    Number(payload?.image_ids?.length || 0) + Number(payload?.folder_ids?.length || 0)
  );

  const canDropOnFolder = (targetFolderId, payload = dragPayload) => {
    if (!payload || !getDragItemCount(payload)) return false;
    if ((targetFolderId || null) === (currentFolderId || null)) return false;
    if (targetFolderId && payload.folder_ids.includes(targetFolderId)) return false;

    return true;
  };

  const cancelFolderAutoExpand = () => {
    if (dragExpandTimeoutRef.current) {
      window.clearTimeout(dragExpandTimeoutRef.current.timer);
      dragExpandTimeoutRef.current = null;
    }
  };

  const scheduleFolderAutoExpand = (folderId) => {
    if (!folderId || expandedFolderIds.includes(folderId)) return;
    if (dragExpandTimeoutRef.current?.folderId === folderId) return;

    cancelFolderAutoExpand();
    dragExpandTimeoutRef.current = {
      folderId,
      timer: window.setTimeout(() => {
        setExpandedFolderIds((prev) => (
          prev.includes(folderId) ? prev : [...prev, folderId]
        ));
        dragExpandTimeoutRef.current = null;
      }, 650),
    };
  };

  const resetDragState = () => {
    cancelFolderAutoExpand();
    dragPayloadRef.current = null;
    setDragPayload(null);
    setDragOverFolderId(null);
    setDragInvalidFolderId(null);
  };

  const handleDndDragStart = (event) => {
    const { dragType, itemId } = event.active.data.current || {};

    if (!dragType || !itemId) {
      resetDragState();
      return;
    }

    const payload = getDragPayload(dragType, itemId);
    dragPayloadRef.current = payload;
    setDragPayload(payload);
  };

  const handleDndDragOver = (event) => {
    const payload = dragPayloadRef.current || dragPayload;
    const dropData = event.over?.data.current;

    if (!payload || dropData?.dropType !== "folder") {
      cancelFolderAutoExpand();
      setDragOverFolderId(null);
      setDragInvalidFolderId(null);
      return;
    }

    const targetFolderId = dropData.folderId || null;
    const targetKey = targetFolderId || "root";

    if (!canDropOnFolder(targetFolderId, payload)) {
      cancelFolderAutoExpand();
      setDragOverFolderId(null);
      setDragInvalidFolderId(targetKey);
      return;
    }

    setDragOverFolderId(targetKey);
    setDragInvalidFolderId(null);

    if (targetFolderId && dropData.hasChildren && !dropData.expanded) {
      scheduleFolderAutoExpand(targetFolderId);
    }
  };

  const handleDndDragEnd = async (event) => {
    const payload = dragPayloadRef.current || dragPayload;
    const dropData = event.over?.data.current;

    if (payload && dropData?.dropType === "folder") {
      await moveDraggedPayload(dropData.folderId || null, payload);
      return;
    }

    resetDragState();
  };

  const moveDraggedPayload = async (targetFolderId, payload = dragPayload) => {
    if (!canDropOnFolder(targetFolderId, payload)) {
      resetDragState();
      return;
    }

    const itemCount = getDragItemCount(payload);
    const folderCount = payload.folder_ids.length;

    setDragOverFolderId(null);
    setDragInvalidFolderId(null);
    cancelFolderAutoExpand();

    if (folderCount) {
      const confirmed = await confirmModal.configAlertModal({
        title: "Move Folder",
        message: `Move ${itemCount} selected item${itemCount === 1 ? "" : "s"} to this folder?`,
        type: "warning",
        confirmText: "Yes, Move",
        cancelText: "Cancel",
      });

      if (!confirmed) {
        confirmModal.handleAlertClose();
        resetDragState();
        return;
      }
    }

    try {
      await api.post("/media/move", {
        image_ids: payload.image_ids,
        folder_ids: payload.folder_ids,
        target_folder_id: targetFolderId,
      });

      setSelectedFolders([]);
      setSelectedImages([]);
      await fetchFolderTree();
      await fetchMedia(1);
      toastNotify.success(`${itemCount} item${itemCount === 1 ? "" : "s"} moved`);
    } catch (error) {
      console.error(error);
      toastNotify.error(error.response?.data?.message || "Failed to move dragged items");
    } finally {
      confirmModal.handleAlertClose();
      resetDragState();
    }
  };

  const refreshAfterUpload = async () => {
    await fetchMedia(1);
    await fetchFolderTree()
    await fetchStats();
  };

  const saveImageMetadata = async (image, form) => {
    try {
      const response = await api.put(`/media/update/${image.id}`, form);
      const updatedImage = response.data?.image;

      if (updatedImage) {
        setImages((prev) => prev.map((item) => (
          item.id === updatedImage.id ? updatedImage : item
        )));
        setInfoImage(updatedImage);
      }

      toastNotify.success("Metadata saved");
    } catch (error) {
      console.error(error);
      toastNotify.error(error.response?.data?.message || "Failed to save metadata");
      throw error;
    }
  };

  const renderFileIcon = (image) => {
    if (image.mime_type?.startsWith("image/")) {
      return <ImageIcon size={18} />;
    }
    if (image.mime_type?.startsWith("video/")) {
      return <Video size={18} />;
    }
    if (image.mime_type?.startsWith("audio/")) {
      return <Music size={18} />;
    }
    if (image.mime_type?.includes("zip") || image.mime_type?.includes("compressed") || image.mime_type?.includes("archive")) {
      return <Archive size={18} />;
    }
    if (image.mime_type?.includes("pdf") || image.mime_type?.startsWith("text/") || image.mime_type?.includes("document")) {
      return <FileText size={18} />;
    }

    return <File size={18} />;
  };

  const renderFilePreview = (image) => {
    if (image.mime_type?.startsWith("image/")) {
      return (
        <img
          src={image.thumb_url || image.url}
          alt={image.alt_text || mediaDisplayName(image)}
          className="h-full w-full object-cover"
          loading="lazy"
          decoding="async"
        />
      );
    }

    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-slate-100 text-slate-500">
        {React.cloneElement(renderFileIcon(image), { size: 34 })}
        <span className="max-w-full truncate px-2 text-xs font-medium uppercase">
          {image.mime_type?.split("/").pop() || "file"}
        </span>
      </div>
    );
  };

  const folderCountLabel = (folder) => {
    const directFiles = Number(folder.file_count || folder.media_count || 0);
    const totalFiles = Number(folder.total_files_count || directFiles);
    const childFolders = Number(folder.child_folder_count || folder.children_count || 0);

    return `${totalFiles} file${totalFiles === 1 ? "" : "s"}${childFolders ? ` · ${childFolders} folder${childFolders === 1 ? "" : "s"}` : ""}`;
  };

  const selectedCount = selectedFolders.length + selectedImages.length;
  const dragItemCount = getDragItemCount(dragPayload);

  return (
    <>
      <DndContext
        sensors={sensors}
        collisionDetection={pointerWithin}
        onDragStart={handleDndDragStart}
        onDragOver={handleDndDragOver}
        onDragEnd={handleDndDragEnd}
        onDragCancel={resetDragState}
      >
      <div className="space-y-4">
            <div>
            <h2 className="text-xl font-bold">Manage Media Library</h2>
          </div>

        <MediaStatsCards
          stats={stats}
        filters={filters}
        onReset={resetAllFilters}
        onUpdateFilters={updateFilters}
      />

        <MediaToolbar
          searchInput={searchInput}
          sortBy={sortBy}
          viewMode={viewMode}
          visibleItemCount={visibleItemCount}
          allVisibleSelected={allVisibleSelected}
          someVisibleSelected={someVisibleSelected}
          total={meta.total}
          onSearchSubmit={handleSearchSubmit}
          onSearchInputChange={setSearchInput}
          onSortChange={(nextSort) => {
            setSortBy(nextSort);
            setPage(1);
          }}
          onViewModeChange={setViewMode}
          onSelectAllVisible={toggleSelectAllVisible}
          onAddFolder={() => createFolder(currentFolderId, "content")}
          onUpload={() => setUploadOpen(true)}
        />

        <MediaFilters
          filters={filters}
          onChange={updateFilters}
          onReset={resetFilters}
        />

        <MediaBreadcrumbs
          breadcrumbs={breadcrumbs}
          onReset={resetAllFilters}
          onOpenFolder={openFolder}
        />
        <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
          <MediaSidebar
            folderTree={folderTree}
            currentFolderId={currentFolderId}
            expandedFolderIds={expandedFolderIds}
            renamingFolderId={renamingFolderId}
            renamingSource={renamingSource}
            renameValue={renameValue}
            dragOverFolderId={dragOverFolderId}
            dragInvalidFolderId={dragInvalidFolderId}
            canDropOnFolder={canDropOnFolder}
            onReset={resetAllFilters}
            onRenameValueChange={setRenameValue}
            onFinishRename={finishRename}
            onStartRename={startRename}
            onCancelRename={cancelRename}
            onCreateSubfolder={(folderId) => createFolder(folderId, "tree")}
            onDelete={deleteFolder}
            onToggle={toggleTreeFolder}
            onOpen={openFolder}
          />

        <div className="min-w-0 rounded-md border bg-white p-4">
          {loading ? (
            <div className="flex min-h-80 items-center justify-center text-slate-500">
              <Loader className="mr-2 animate-spin" size={20} />
              Loading media...
            </div>
          ) : viewMode === "grid" ? (
            <MediaGrid
              folders={folders}
              images={images}
              selectedFolderSet={selectedFolderSet}
              selectedImageSet={selectedImageSet}
              dragFolderSet={dragFolderSet}
              dragImageSet={dragImageSet}
              dragOverFolderId={dragOverFolderId}
              dragInvalidFolderId={dragInvalidFolderId}
              renamingFolderId={renamingFolderId}
              renamingSource={renamingSource}
              renameValue={renameValue}
              renameInputRef={renameInputRef}
              renamingImageId={renamingImageId}
              imageRenameValue={imageRenameValue}
              imageRenameInputRef={imageRenameInputRef}
              onRenameValueChange={setRenameValue}
              onFinishRename={finishRename}
              onCancelRename={cancelRename}
              onImageRenameValueChange={setImageRenameValue}
              onStartImageRename={startImageRename}
              onFinishImageRename={finishImageRename}
              onCancelImageRename={cancelImageRename}
              onOpenFolder={openFolder}
              onCreateFolder={createFolder}
              onStartRename={startRename}
              onDeleteFolder={deleteFolder}
              onMoveFolder={openMoveForFolder}
              onToggleFolderSelection={toggleFolderSelection}
              onToggleImageSelection={toggleImageSelection}
              onViewInfo={setInfoImage}
              onToggleFavorite={toggleFavorite}
              onCopyLink={copyLink}
              onRestoreImage={restoreImage}
              onForceDeleteImage={forceDeleteImage}
              onMoveImage={openMoveForImage}
              onDeleteImage={deleteImage}
              renderFileIcon={renderFileIcon}
              renderFilePreview={renderFilePreview}
              mediaDisplayName={mediaDisplayName}
              folderCountLabel={folderCountLabel}
            />
          ) : (
            <MediaList
              folders={folders}
              images={images}
              visibleItemCount={visibleItemCount}
              allVisibleSelected={allVisibleSelected}
              selectedFolderSet={selectedFolderSet}
              selectedImageSet={selectedImageSet}
              selectAllListRef={selectAllListRef}
              renamingFolderId={renamingFolderId}
              renamingSource={renamingSource}
              renameValue={renameValue}
              renameInputRef={renameInputRef}
              renamingImageId={renamingImageId}
              imageRenameValue={imageRenameValue}
              imageRenameInputRef={imageRenameInputRef}
              onRenameValueChange={setRenameValue}
              onFinishRename={finishRename}
              onCancelRename={cancelRename}
              onImageRenameValueChange={setImageRenameValue}
              onStartImageRename={startImageRename}
              onFinishImageRename={finishImageRename}
              onCancelImageRename={cancelImageRename}
              onSelectAllVisible={toggleSelectAllVisible}
              onOpenFolder={openFolder}
              onCreateFolder={createFolder}
              onMoveFolder={openMoveForFolder}
              onStartRename={startRename}
              onDeleteFolder={deleteFolder}
              onToggleFolderSelection={toggleFolderSelection}
              onToggleImageSelection={toggleImageSelection}
              onViewInfo={setInfoImage}
              onToggleFavorite={toggleFavorite}
              onCopyLink={copyLink}
              onRestoreImage={restoreImage}
              onForceDeleteImage={forceDeleteImage}
              onMoveImage={openMoveForImage}
              onDeleteImage={deleteImage}
              renderFileIcon={renderFileIcon}
              mediaDisplayName={mediaDisplayName}
              folderCountLabel={folderCountLabel}
            />
          )}

          <MediaPagination
            meta={meta}
            page={page}
            perPage={perPage}
            loading={loading}
            onPerPageChange={(nextPerPage) => {
              setPerPage(nextPerPage);
              setPage(1);
            }}
            onPageChange={setPage}
          />
        </div>
        </div>
      </div>

      <DragOverlay>
        {dragPayload ? (
          <div className="pointer-events-none flex items-center gap-2 rounded-full border border-emerald-200 bg-white px-3 py-1.5 text-xs font-medium text-emerald-700 shadow-lg">
            <FolderInput size={14} />
            Move {dragItemCount} item{dragItemCount === 1 ? "" : "s"}
          </div>
        ) : null}
      </DragOverlay>
      </DndContext>

      <BulkActionBar
        selectedCount={selectedCount}
        selectedImageCount={selectedImages.length}
        canMoveStorage={canMoveSelectionStorage}
        trashStatus={filters.trash_status}
        onMove={() => setMoveOpen(true)}
        onMoveStorage={() => setStorageMoveOpen(true)}
        onRestore={bulkRestoreSelected}
        onDelete={bulkDeleteSelected}
      />

      <UploadMediaModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        folderId={currentFolderId}
        onUploaded={refreshAfterUpload}
      />

      <MoveMediaModal
        open={moveOpen}
        onClose={() => setMoveOpen(false)}
        folderTree={folderTree}
        selectedFolderIds={selectedFolders}
        selectedImageIds={selectedImages}
        currentFolderId={currentFolderId}
        onMove={moveSelected}
      />

      <MoveStorageModal
        open={storageMoveOpen}
        onClose={() => setStorageMoveOpen(false)}
        profiles={storageProfiles}
        activeProfileId={activeStorageProfileId}
        selectedFiles={selectedStorageFiles}
        selectedFolderCount={selectedFolders.length}
        saving={storageMoveSaving}
        onMove={moveSelectedToStorage}
      />

      <MediaInfoModal
        image={infoImage}
        onClose={() => setInfoImage(null)}
        onCopyLink={copyLink}
        onSave={saveImageMetadata}
      />

      <ConfirmAlertModal
        alertModalContent={confirmModal.alertModalContent}
        handleAlertConfirm={confirmModal.handleAlertConfirm}
        handleAlertClose={confirmModal.handleAlertClose}
      />
    </>
  );
}
