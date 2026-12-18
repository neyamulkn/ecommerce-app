import { Upload, X, Download, Trash2, Loader } from "lucide-react";
import { useState, useRef, useEffect } from "react";

import api from "@backend/api/axios";
import { toastNotify } from "@backend/utils/toast";
import { formatDate } from "@backend/utils/adminDateTimeFormat";

const MediaManagerModal = ({ isOpen, onClose, onSelect }) => {
    const [uploadProgress, setUploadProgress] = useState(0);
    const [uploading, setUploading] = useState(false);
    const [loading, setLoading] = useState(false);
    const [isLoadingMore, setIsLoadingMore] = useState(false);
    const [selectedImage, setSelectedImage] = useState(null);
    const [uploadedImages, setUploadedImages] = useState([]);
    const [currentPage, setCurrentPage] = useState(1);
    const [hasMore, setHasMore] = useState(true);
    const [totalImages, setTotalImages] = useState(0);
    const fileInputRef = useRef(null);
    const dragAreaRef = useRef(null);
    const gridContainerRef = useRef(null);
    const perPage = 12;

    // Fetch previously uploaded images when modal opens
    useEffect(() => {
        if (isOpen) {
            setCurrentPage(1);
            setUploadedImages([]);
            fetchUploadedImages(1);
        }
    }, [isOpen]);

    // Handle infinite scroll
    useEffect(() => {
        const container = gridContainerRef.current;
        if (!container) return;

        const handleScroll = () => {
            const { scrollTop, scrollHeight, clientHeight } = container;
            // Load more when user is 200px from bottom
            if (scrollHeight - scrollTop - clientHeight < 200 && hasMore && !isLoadingMore && !loading) {
                fetchMoreImages(currentPage + 1);
            }
        };

        container.addEventListener('scroll', handleScroll);
        return () => container.removeEventListener('scroll', handleScroll);
    }, [hasMore, isLoadingMore, loading, currentPage]);

    const fetchUploadedImages = async (page = 1) => {
        setLoading(true);
        try {
            const res = await api.get('/upload/images', {
                params: { page, perPage },
            });
            if (res.data && Array.isArray(res.data.images)) {
                setUploadedImages(res.data.images);
                setCurrentPage(page);
                setHasMore(res.data.hasMore || false);
                setTotalImages(res.data.total || 0);
            }
        } catch (e) {
            console.error('Failed to fetch images:', e);
            toastNotify.error('Failed to load previously uploaded images');
        } finally {
            setLoading(false);
        }
    };

    const fetchMoreImages = async (page) => {
        setIsLoadingMore(true);
        try {
            const res = await api.get('/upload/images', {
                params: { page, perPage },
            });
            if (res.data && Array.isArray(res.data.images)) {
                setUploadedImages((prev) => [...prev, ...res.data.images]);
                setCurrentPage(page);
                setHasMore(res.data.hasMore || false);
            }
        } catch (e) {
            console.error('Failed to fetch more images:', e);
        } finally {
            setIsLoadingMore(false);
        }
    };

    const handleDragOver = (e) => {
        e.preventDefault();
        dragAreaRef.current?.classList.add('border-blue-500', 'bg-blue-50');
    };

    const handleDragLeave = (e) => {
        e.preventDefault();
        dragAreaRef.current?.classList.remove('border-blue-500', 'bg-blue-50');
    };

    const handleDrop = (e) => {
        e.preventDefault();
        dragAreaRef.current?.classList.remove('border-blue-500', 'bg-blue-50');
        const files = e.dataTransfer.files;
        if (files.length > 0) {
            uploadFile(files[0]);
        }
    };

    const handleFileSelect = (e) => {
        const file = e.target.files?.[0];
        if (file) {
            uploadFile(file);
        }
    };

    const uploadFile = async (file) => {
        if (!file) return;

        // Validate file type
        const allowed = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml'];
        if (!allowed.includes(file.type)) {
            toastNotify.error('Invalid file type. Allowed: jpg, png, gif, webp, svg');
            return;
        }

        // Validate file size (max 10MB)
        if (file.size > 10 * 1024 * 1024) {
            toastNotify.error('File size must be less than 10MB');
            return;
        }

        setUploading(true);
        setUploadProgress(0);

        try {
            const formData = new FormData();
            formData.append('file', file);

            const res = await api.post('/upload/images', formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
                onUploadProgress: (progressEvent) => {
                    const progress = Math.round((progressEvent.loaded / progressEvent.total) * 100);
                    setUploadProgress(progress);
                },
            });

            if (res.data && res.data.url) {
                const imageData = {
                    url: res.data.url,
                    filename: res.data.filename,
                    size: res.data.size,
                    size_formatted: res.data.size_formatted,
                    width: res.data.width,
                    height: res.data.height,
                    type: res.data.type,
                    uploaded_at: res.data.uploaded_at,
                };
                setSelectedImage(imageData);
                toastNotify.success('Image uploaded successfully');
                // Reload images from page 1 to include the new image
                fetchUploadedImages(1);
            }
        } catch (e) {
            console.error(e);
            toastNotify.error(e.response?.data?.message || 'Upload failed');
        } finally {
            setUploading(false);
            setUploadProgress(0);
            if (fileInputRef.current) {
                fileInputRef.current.value = null;
            }
        }
    };

    const handleSelectImage = () => {
        if (selectedImage) {
            onSelect(selectedImage);
            onClose();
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg w-11/12 h-[80vh] max-w-6xl flex flex-col">
                {/* Header */}
                <div className="flex justify-between items-center border-b p-4">
                    <h2 className="text-lg font-semibold text-gray-800">Image Manager</h2>
                    <button
                        onClick={onClose}
                        className="text-gray-500 hover:text-gray-700 transition"
                    >
                        <X size={24} />
                    </button>
                </div>

                {/* Content */}
                <div className="flex flex-1 overflow-hidden">
                    {/* Upload Area & Image List */}
                    <div className="flex-1 flex flex-col border-r overflow-y-auto">
                        {/* Upload Area */}
                        <div
                            ref={dragAreaRef}
                            onClick={() => fileInputRef.current?.click()}
                            onDragOver={handleDragOver}
                            onDragLeave={handleDragLeave}
                            onDrop={handleDrop}
                            className="border-2 border-dashed border-gray-300 rounded-lg m-4 p-8 cursor-pointer transition hover:border-blue-400 hover:bg-blue-50 flex flex-col items-center justify-center min-h-40"
                        >
                            <Upload size={32} className="text-gray-400 mb-2" />
                            <p className="text-sm text-gray-600 font-semibold">
                                Drag & drop images here or click to browse
                            </p>
                            <p className="text-xs text-gray-500 mt-1">
                                Supported: JPG, PNG, GIF, WebP, SVG (Max 10MB)
                            </p>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/*"
                                onChange={handleFileSelect}
                                className="hidden"
                            />
                        </div>

                        {/* Upload Progress */}
                        {uploading && (
                            <div className="mx-4 mb-4">
                                <div className="flex justify-between items-center mb-2">
                                    <span className="text-sm text-gray-600">Uploading...</span>
                                    <span className="text-sm font-semibold text-gray-600">{uploadProgress}%</span>
                                </div>
                                <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
                                    <div
                                        className="h-full bg-blue-500 transition-all duration-300"
                                        style={{ width: `${uploadProgress}%` }}
                                    />
                                </div>
                            </div>
                        )}

                        {/* Uploaded Images Grid */}
                        <div className="px-4 pb-4 flex-1 overflow-y-auto" ref={gridContainerRef}>
                            <div className="flex items-center justify-between mb-2 sticky top-0 bg-white py-2">
                                <h3 className="text-sm font-semibold text-gray-700">
                                    Previously Uploaded ({uploadedImages.length} of {totalImages})
                                </h3>
                                {(loading || isLoadingMore) && <Loader size={16} className="animate-spin text-blue-500" />}
                            </div>
                            {loading ? (
                                <div className="flex items-center justify-center h-32 text-gray-500">
                                    <div className="flex flex-col items-center">
                                        <Loader size={32} className="animate-spin mb-2" />
                                        <p className="text-sm">Loading images...</p>
                                    </div>
                                </div>
                            ) : uploadedImages.length === 0 ? (
                                <div className="flex items-center justify-center h-32 text-gray-400 border border-dashed border-gray-300 rounded-lg">
                                    <p className="text-sm">No images uploaded yet</p>
                                </div>
                            ) : (
                                <>
                                    <div className="grid grid-cols-3 gap-3">
                                        {uploadedImages.map((img, idx) => (
                                            <div
                                                key={idx}
                                                onClick={() => setSelectedImage(img)}
                                                className={`relative cursor-pointer border-2 rounded-lg overflow-hidden transition ${
                                                    selectedImage?.url === img.url
                                                        ? 'border-blue-500 shadow-lg'
                                                        : 'border-gray-200 hover:border-gray-300'
                                                }`}
                                            >
                                                <img
                                                    src={img.url}
                                                    alt={img.filename}
                                                    className="w-full h-24 object-cover"
                                                />
                                                {selectedImage?.url === img.url && (
                                                    <div className="absolute top-0 right-0 flex items-center justify-center">
                                                        <div className="w-6 h-6 bg-blue-500 rounded-full border-2 border-white flex items-center justify-center">
                                                            <span className="text-white text-xs">✓</span>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                    {isLoadingMore && (
                                        <div className="flex items-center justify-center py-6">
                                            <Loader size={24} className="animate-spin text-blue-500" />
                                            <span className="ml-2 text-sm text-gray-600">Loading more images...</span>
                                        </div>
                                    )}
                                    {!hasMore && uploadedImages.length > 0 && totalImages > 12 && (
                                        <div className="flex items-center justify-center py-4 text-sm text-gray-500">
                                            <p>No more images to load</p>
                                        </div>
                                    )}
                                </>
                            )}
                        </div>
                    </div>

                    {/* Image Details Panel */}
                    <div className="w-80 border-l bg-gray-50 p-4 overflow-y-auto flex flex-col">
                        {selectedImage ? (
                            <>
                                <h3 className="font-semibold text-gray-800 mb-4">Image Details</h3>

                                {/* Large Preview */}
                                <div className="mb-4 rounded-lg overflow-hidden border border-gray-200">
                                    <img
                                        src={selectedImage.url}
                                        alt={selectedImage.filename}
                                        className="w-full h-auto"
                                    />
                                </div>

                                {/* Details List */}
                                <div className="space-y-3 flex-1 mb-4">
                                    <DetailRow
                                        label="Filename"
                                        value={selectedImage.filename}
                                    />
                                    <DetailRow
                                        label="File Size"
                                        value={selectedImage.size_formatted}
                                    />
                                    <DetailRow
                                        label="Dimensions"
                                        value={
                                            selectedImage.width && selectedImage.height
                                                ? `${selectedImage.width} × ${selectedImage.height} px`
                                                : 'N/A'
                                        }
                                    />
                                    <DetailRow
                                        label="Type"
                                        value={selectedImage.type?.toUpperCase() || 'N/A'}
                                    />
                                    <DetailRow
                                        label="Uploaded"
                                        value={formatDate(selectedImage.uploaded_at)}
                                    />
                                </div>

                                {/* URL */}
                                <div className="mb-4 p-2 bg-white rounded border border-gray-200">
                                    <p className="text-xs text-gray-600 mb-1 font-semibold">URL</p>
                                    <input
                                        type="text"
                                        value={selectedImage.url}
                                        readOnly
                                        className="w-full text-xs border rounded px-2 py-2 text-gray-600 bg-gray-100"
                                    />
                                </div>

                                {/* Action Buttons */}
                                <div className="flex gap-2">
                                    <button
                                        onClick={() => {
                                            window.open(selectedImage.url, '_blank');
                                        }}
                                        className="flex-1 flex items-center justify-center gap-1 px-3 py-2 bg-gray-600 text-white rounded text-xs hover:bg-gray-700 transition"
                                    >
                                        <Download size={14} /> Open
                                    </button>
                                    <button
                                        onClick={() => {
                                            const newImages = uploadedImages.filter(
                                                (img) => img.url !== selectedImage.url
                                            );
                                            setUploadedImages(newImages);
                                            setSelectedImage(null);
                                            toastNotify.info('Image removed from library');
                                        }}
                                        className="flex-1 flex items-center justify-center gap-1 px-3 py-2 bg-red-600 text-white rounded text-xs hover:bg-red-700 transition"
                                    >
                                        <Trash2 size={14} /> Remove
                                    </button>
                                </div>

                                {/* Select Button */}
                                <button
                                    onClick={handleSelectImage}
                                    className="w-full mt-4 px-4 py-2 bg-blue-600 text-white rounded font-semibold hover:bg-blue-700 transition"
                                >
                                    Select Image
                                </button>
                            </>
                        ) : (
                            <div className="flex flex-col items-center justify-center h-full text-gray-500">
                                <img
                                    src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='48' height='48' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'%3E%3Crect x='3' y='3' width='18' height='18' rx='2'/%3E%3Ccircle cx='8.5' cy='8.5' r='1.5'/%3E%3Cpath d='M21 15l-5-5L5 21'/%3E%3C/svg%3E"
                                    alt="No image"
                                    className="mb-2 opacity-50"
                                />
                                <p className="text-sm">No image selected</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

const DetailRow = ({ label, value }) => (
    <div className="bg-white p-3 rounded border border-gray-200">
        <p className="text-xs text-gray-600 font-semibold mb-1">{label}</p>
        <p className="text-sm text-gray-800 break-all">{value}</p>
    </div>
);

export default MediaManagerModal;
