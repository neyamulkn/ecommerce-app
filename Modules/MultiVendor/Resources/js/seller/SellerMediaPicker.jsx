import { MediaLibraryModal } from "@backend/modal/media/MediaManagerModal";

import { sellerApi } from "./sellerApi";

const uploadSettings = {
    allowed_image_types: ["jpg", "jpeg", "png", "webp"],
    allowed_video_types: ["mp4", "webm", "mov"],
    max_image_size: 5,
    max_video_size: 50,
};

// Shared presentation; the seller endpoint enforces upload ownership.
const listMedia = async ({ params, signal }) => {
    const response = await sellerApi.productMedia({
        search: params.search,
        file_type: params.file_type,
        cursor: params.cursor,
    }, { signal });
    const nextCursor = response.data.meta?.next_cursor || null;
    return { data: {
        images: response.data.data || [],
        folders: [],
        breadcrumbs: [],
        hasMore: Boolean(nextCursor),
        next_cursor: nextCursor,
        total: null,
    } };
};

export default function SellerMediaPicker(props) {
    return <MediaLibraryModal
        {...props}
        listMedia={listMedia}
        uploadFile={sellerApi.uploadProductMedia}
        uploadSettings={uploadSettings}
        foldersEnabled={false}
        showOwnerFilter={false}
        showSortFilter={false}
        showFileTypeFilter={false}
        allowManage={false}
    />;
}
