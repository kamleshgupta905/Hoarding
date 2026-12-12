// Only derive thumbnails for known Drive hosts. Never pass an arbitrary URL to Drive.
export function driveFileId(src) {
    if (typeof src !== 'string' || !/^https?:\/\//i.test(src)) return null;
    try {
        const { hostname, pathname, searchParams } = new URL(src);
        if (!['drive.google.com', 'docs.google.com', 'lh3.googleusercontent.com'].includes(hostname)) return null;
        const id = pathname.match(/\/d\/([\w-]+)(?:[=/]|$)/)?.[1] || searchParams.get('id');
        return id && /^[\w-]+$/.test(id) ? id : null;
    } catch { return null; }
}

export function drivePreview(src, width) {
    if (!width) return src;
    const id = driveFileId(src);
    return id ? 'https://drive.google.com/thumbnail?id=' + id + '&sz=w' + width : src;
}
