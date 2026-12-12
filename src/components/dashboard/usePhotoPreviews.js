import { useEffect, useRef, useState } from 'react';
import { prepareImageOrientation } from '../../core/imageOrientation';
import { detectStaffPhotoOrientation } from '../../services/dataService';

export function useFilePreview(file) {
    const image = useRef(null);
    useEffect(() => {
        if (!file || !image.current) return;
        const url = URL.createObjectURL(file);
        image.current.src = url;
        return () => URL.revokeObjectURL(url);
    }, [file]);
    return image;
}

export function useDailyPreviewCleanup(images) {
    const urls = useRef(new Set());
    useEffect(() => {
        const next = new Set(images.map(item => item?.preview).filter(url => typeof url === 'string' && url.startsWith('blob:')));
        for (const old of urls.current) if (!next.has(old)) URL.revokeObjectURL(old);
        urls.current = next;
    }, [images]);
    useEffect(() => () => {
        for (const url of urls.current) URL.revokeObjectURL(url);
        urls.current.clear();
    }, []);
}

function release(preview) {
    if (preview?.rotation && preview.previewUrl?.startsWith('blob:')) URL.revokeObjectURL(preview.previewUrl);
}

export function needsOrientation(upload) {
    return upload?.Status === 'REVIEW_REQUIRED' && Boolean(upload.ImageURL)
        && String(upload.OrientationNormalized).toLowerCase() !== 'true';
}

async function legacyPreview(upload) {
    const source = upload.ImageURL;
    const initial = await prepareImageOrientation(source);
    if (initial.rotation) return initial;
    const rotation = (await detectStaffPhotoOrientation(source)).rotation || (initial.height > initial.width ? 270 : 0);
    // Do not retain a duplicate of the original image in memory.
    return rotation ? prepareImageOrientation(source, rotation) : { rotation: 0, previewUrl: source };
}

export function useReviewPreviews(uploads, visible) {
    const cache = useRef(new Map());
    const [previews, setPreviews] = useState({});
    useEffect(() => {
        const items = visible ? uploads.filter(needsOrientation) : [];
        const sources = new Map(items.map(item => [item.UploadId, item.ImageURL]));
        const current = cache.current;
        const publish = () => setPreviews(Object.fromEntries([...current].map(([id, entry]) => [id, entry.preview])));
        let removed = false;
        for (const [id, entry] of current) {
            if (entry.source !== sources.get(id)) {
                release(entry.preview);
                current.delete(id);
                removed = true;
            }
        }
        if (removed) publish();
        let cancelled = false;
        async function prepare() {
            for (const upload of items) {
                if (cancelled) return;
                if (current.has(upload.UploadId)) continue;
                let preview;
                try { preview = await legacyPreview(upload); }
                catch { preview = { rotation: 0, previewUrl: upload.ImageURL }; }
                if (cancelled) { release(preview); return; }
                current.set(upload.UploadId, { source: upload.ImageURL, preview });
                publish();
            }
        }
        prepare();
        return () => { cancelled = true; };
    }, [uploads, visible]);
    useEffect(() => {
        const current = cache.current;
        return () => {
            current.forEach(entry => release(entry.preview));
            current.clear();
        };
    }, []);
    return previews;
}
