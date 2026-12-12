export function isStaffLaunch({ location, electronAPI, isStaffApp, Capacitor }) {
    if (electronAPI?.isElectron) return false;
    const params = new URLSearchParams(location.search);
    return Boolean(isStaffApp || Capacitor?.isNativePlatform?.()
        || params.get('mode') === 'staff' || params.get('app') === 'staff'
        || /^\/staff(?:\/upload)?\/?$/.test(location.pathname));
}
