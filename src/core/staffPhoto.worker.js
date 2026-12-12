import { stampStaffGpsPhoto } from './staffGpsStamp';

self.onmessage = async ({ data: { id, blob, gps, stamp, quality } }) => {
    try {
        const image = await stampStaffGpsPhoto(blob, gps, stamp.siteInfo, stamp.site, quality);
        self.postMessage({ id, image });
    } catch {
        self.postMessage({ id, image: null });
    }
};
