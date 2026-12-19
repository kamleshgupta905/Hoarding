import { offlinePhotoTarget, stampStaffGpsPhoto } from './staffGpsStamp';

self.onmessage = async ({ data: { id, blob, gps, stamp, quality, detectOnly } }) => {
    try {
        if (detectOnly) {
            const target = await offlinePhotoTarget(blob);
            self.postMessage({ id, result: { target } });
            return;
        }
        const image = await stampStaffGpsPhoto(blob, gps, stamp.siteInfo, stamp.site, quality, stamp.target);
        self.postMessage({ id, image });
    } catch {
        self.postMessage({ id, image: null });
    }
};
