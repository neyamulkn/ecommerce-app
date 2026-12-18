import { ArrowUpRight, Download, Eye, FileText, Loader2, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

import api from '@backend/api/axios';
import FileViewerModal from '@backend/components/media/file/FileViewerModal';
import { Button } from '@backend/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@backend/components/ui/dialog';
import { TabsContent } from '@backend/components/ui/tabs';
import { useSiteSetting } from '@backend/helpers/SiteSettings';
import useCan from '@backend/hooks/useCan';
import {
    getAllowedExtensionsForFileType,
    getMaxUploadSizeForFileType,
    getUploadAcceptForFileType,
    validateUploadFile,
} from '@backend/modal/media/components/mediaUploadRules';
import { toastNotify } from '@backend/utils/toast';

import { EmptyState } from './CustomerDetailsUi';
import { formatDate, formatFileSize, titleCase } from './customerProfileUtils';

const STATUS_CLASSES = {
    available: 'bg-blue-100 text-blue-700', uploaded: 'bg-blue-100 text-blue-700', pending_review: 'bg-amber-100 text-amber-700',
    verified: 'bg-green-100 text-green-700', rejected: 'bg-red-100 text-red-700', expired: 'bg-red-100 text-red-700', missing: 'bg-gray-100 text-gray-500',
};

async function fetchDocumentBlob(url) {
    if (/^https?:\/\//i.test(url) || url.startsWith('/storage/')) {
        const response = await fetch(url, { credentials: 'same-origin' });
        if (!response.ok) throw new Error('Unable to load this document.');
        return response.blob();
    }

    const response = await api.get(url, { responseType: 'blob' });
    return response.data;
}

export default function DocumentsTab({ customerId, documents, onUploaded }) {
    const can = useCan();
    const mediaSettings = useSiteSetting('media_settings.upload') || {};
    const allowedImageTypes = getAllowedExtensionsForFileType(mediaSettings, 'image');
    const allowedDocumentTypes = getAllowedExtensionsForFileType(mediaSettings, 'document');
    const accept = [getUploadAcceptForFileType(mediaSettings, 'image'), getUploadAcceptForFileType(mediaSettings, 'document')].filter(Boolean).join(',');
    const imageMaxSize = getMaxUploadSizeForFileType(mediaSettings, 'image');
    const documentMaxSize = getMaxUploadSizeForFileType(mediaSettings, 'document');
    const allowedTypeText = [...new Set([...allowedImageTypes, ...allowedDocumentTypes])].map((extension) => extension.toUpperCase()).join(', ');
    const uploadSizeText = imageMaxSize === documentMaxSize ? `maximum ${imageMaxSize} MB each` : `images up to ${imageMaxSize} MB and documents up to ${documentMaxSize} MB each`;
    const inputRef = useRef(null);
    const [previewFile, setPreviewFile] = useState(null);
    const [previewingId, setPreviewingId] = useState(null);
    const [uploadOpen, setUploadOpen] = useState(false);
    const [pendingDocuments, setPendingDocuments] = useState([]);
    const [uploading, setUploading] = useState(false);

    useEffect(() => () => {
        if (previewFile?.url) URL.revokeObjectURL(previewFile.url);
    }, [previewFile]);

    const openDocument = async (document) => {
        if (!document.preview_url) return;
        setPreviewingId(document.id);
        try {
            const blob = await fetchDocumentBlob(document.preview_url);
            setPreviewFile({ url: URL.createObjectURL(blob), name: document.file_name || document.name, mime_type: document.mime_type, size: formatFileSize(document.size) });
        } catch (error) {
            toastNotify.error(error.response?.data?.message || error.message || 'Unable to preview this document.');
        } finally {
            setPreviewingId(null);
        }
    };

    const downloadDocument = async (document) => {
        if (!document.download_url) return;
        try {
            const blob = await fetchDocumentBlob(document.download_url);
            const url = URL.createObjectURL(blob);
            const link = window.document.createElement('a');
            link.href = url;
            link.download = document.file_name || document.name || 'customer-document';
            window.document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(url);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || error.message || 'Unable to download this document.');
        }
    };

    const closeUpload = () => { setUploadOpen(false); setPendingDocuments([]); };
    const uploadDocuments = async () => {
        if (!pendingDocuments.length) return;
        const body = new FormData();
        pendingDocuments.forEach((document) => { body.append('documents[]', document.file); body.append('titles[]', document.title.trim()); });
        setUploading(true);
        try {
            const response = await api.post(`/customers/${customerId}/documents`, body);
            toastNotify.success(response.data?.message || 'Documents uploaded successfully.');
            closeUpload();
            onUploaded?.();
        } catch (error) {
            const validationErrors = error.response?.data?.errors;
            const firstError = validationErrors ? Object.values(validationErrors).flat()[0] : null;
            toastNotify.error(firstError || error.response?.data?.message || 'Unable to upload documents.');
        } finally {
            setUploading(false);
        }
    };

    return (
        <>
            <TabsContent value="documents" className="mt-0">
                <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
                        <div><h3 className="text-sm font-semibold text-slate-900">Documents</h3><p className="mt-0.5 text-xs text-slate-400">Files and documents associated with this customer</p></div>
                        {can('customers-documents-upload') ? <Button type="button" size="sm" onClick={() => setUploadOpen(true)}><Upload className="size-4" />Upload documents</Button> : null}
                    </div>
                    {documents.length ? (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead><tr className="border-b border-slate-100 bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-400"><th className="px-4 py-3">Document</th><th className="px-4 py-3">Related To</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Uploaded</th><th className="w-32 px-4 py-3 text-right">Actions</th></tr></thead>
                                <tbody className="divide-y divide-slate-50">
                                    {documents.map((document, index) => (
                                        <tr key={document.id || `${document.name}-${index}`} className="hover:bg-slate-50/60">
                                            <td className="px-4 py-3 font-medium text-slate-800"><div className="flex items-center gap-2"><FileText className="size-4 text-slate-400" /><div><div>{document.name}</div>{document.file_name ? <div className="mt-0.5 max-w-64 truncate text-xs font-normal text-slate-400">{document.file_name}</div> : null}{document.size ? <div className="mt-0.5 text-xs font-normal text-slate-400">{formatFileSize(document.size)}</div> : null}</div></div></td>
                                            <td className="px-4 py-3 text-xs text-slate-500">{document.related_url ? <Link to={document.related_url} className="inline-flex items-center gap-1 font-medium text-blue-600 hover:text-blue-700 hover:underline">{document.related_label || document.module}<ArrowUpRight className="size-3" /></Link> : document.module || '—'}</td>
                                            <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_CLASSES[document.status] || 'bg-gray-100 text-gray-500'}`}>{titleCase(document.status)}</span></td>
                                            <td className="px-4 py-3 text-xs text-slate-500">{formatDate(document.created_at)}</td>
                                            <td className="px-4 py-3"><div className="flex justify-end gap-1.5">
                                                {document.preview_url ? <Button type="button" size="icon-sm" variant="outline" title={`Preview ${document.name}`} disabled={previewingId === document.id} onClick={() => openDocument(document)}>{previewingId === document.id ? <Loader2 className="size-4 animate-spin" /> : <Eye className="size-4" />}</Button> : null}
                                                {document.download_url ? <Button type="button" size="icon-sm" variant="outline" title={`Download ${document.name}`} onClick={() => downloadDocument(document)}><Download className="size-4" /></Button> : null}
                                                {document.related_url ? <Button asChild size="icon-sm" variant="outline" title={`Open ${document.related_label || document.module}`}><Link to={document.related_url}><ArrowUpRight className="size-4" /></Link></Button> : null}
                                            </div></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : <EmptyState icon={FileText} title="No documents" desc="Customer documents will appear here once added." />}
                </div>
            </TabsContent>

            <FileViewerModal files={previewFile ? [previewFile] : []} open={Boolean(previewFile)} onClose={() => setPreviewFile(null)} />
            <Dialog open={uploadOpen} onOpenChange={(open) => { if (uploading) return; if (open) setUploadOpen(true); else closeUpload(); }}>
                <DialogContent className="max-h-[calc(100vh-1rem)] w-full max-w-[calc(100%-1rem)] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden p-4 sm:max-h-[calc(100vh-2rem)] sm:max-w-lg sm:p-6">
                    <DialogHeader><DialogTitle>Upload customer documents</DialogTitle><DialogDescription>Select one or multiple files, then upload them together.</DialogDescription></DialogHeader>
                    <div className="min-h-0 space-y-3 overflow-y-auto pr-1">
                        <button type="button" disabled={uploading} className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-sm font-medium text-slate-600 hover:border-primary hover:text-primary disabled:cursor-not-allowed disabled:opacity-60" onClick={() => inputRef.current?.click()}><Upload className="size-4" />{pendingDocuments.length ? 'Change selection' : 'Select images or documents'}</button>
                        <input ref={inputRef} type="file" accept={accept} multiple className="hidden" onChange={(event) => {
                            const files = Array.from(event.target.files || []);
                            if (files.length > 10) toastNotify.error('You can upload up to 10 documents at a time.');
                            const validFiles = files.slice(0, 10).filter((file) => {
                                const extension = String(file.name || '').split('.').pop().toLowerCase();
                                const isImage = String(file.type || '').startsWith('image/') || allowedImageTypes.includes(extension);
                                const error = validateUploadFile(file, isImage ? 'image' : 'document', mediaSettings);
                                if (error) toastNotify.error(error);
                                return !error;
                            });
                            setPendingDocuments(validFiles.map((file) => ({ file, title: '' })));
                            event.target.value = '';
                        }} />
                        <p className="text-xs text-slate-500">Up to 10 files{allowedTypeText ? ` (${allowedTypeText})` : ''}; {uploadSizeText}.</p>
                        {pendingDocuments.length ? <div className="divide-y rounded-lg border border-slate-200">{pendingDocuments.map((document, index) => (
                            <div key={`${document.file.name}-${document.file.lastModified}-${index}`} className="flex items-center gap-3 px-3 py-2.5"><FileText className="size-4 shrink-0 text-slate-400" /><div className="min-w-0 flex-1"><input type="text" maxLength={255} value={document.title} disabled={uploading} aria-label={`Title for ${document.file.name}`} placeholder="Document title" className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm outline-none focus:border-primary" onChange={(event) => setPendingDocuments((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, title: event.target.value } : item))} /><p className="mt-1 truncate text-xs text-slate-400">{document.file.name} · {formatFileSize(document.file.size)}</p></div><Button type="button" size="icon-sm" variant="ghost" disabled={uploading} title={`Remove ${document.file.name}`} onClick={() => setPendingDocuments((current) => current.filter((_, itemIndex) => itemIndex !== index))}><X className="size-4" /></Button></div>
                        ))}</div> : null}
                    </div>
                    <DialogFooter className="border-t border-slate-100 pt-4"><Button type="button" variant="outline" disabled={uploading} onClick={closeUpload}>Cancel</Button><Button type="button" disabled={uploading || !pendingDocuments.length} onClick={uploadDocuments}>{uploading ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}{uploading ? 'Uploading...' : 'Upload'}</Button></DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}