import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';

// Keep browser and older installed APKs working while native GPS rolls out.
export function getStaffLocationProvider() {
    return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('Geolocation')
        ? nativeProvider : navigator.geolocation;
}

let permissionRequest;
function ensurePermission() {
    if (!permissionRequest) {
        permissionRequest = (async () => {
            let state = await Geolocation.checkPermissions();
            if (state.location !== 'granted' && state.coarseLocation !== 'granted') {
                state = await Geolocation.requestPermissions({ permissions: ['location'] });
            }
            if (state.location !== 'granted' && state.coarseLocation !== 'granted') {
                throw { code: 'OS-PLUG-GLOC-0003' };
            }
        })().finally(() => { permissionRequest = null; });
    }
    return permissionRequest;
}

const nativeProvider = {
    getCurrentPosition(success, error, options) {
        ensurePermission()
            .then(() => Geolocation.getCurrentPosition({ ...options, timeout: Math.max(options.timeout, 1000) }))
            .then(success, error);
    },
    watchPosition(success, error, options) {
        const watch = { cancelled: false, id: null };
        ensurePermission()
            .then(() => {
                if (watch.cancelled) return;
                return Geolocation.watchPosition(
                    { ...options, minimumUpdateInterval: 2000 },
                    (position, issue) => {
                        if (watch.cancelled) return;
                        if (issue) error(issue);
                        else if (position) success(position);
                    },
                );
            })
            .then(id => {
                watch.id = id;
                if (watch.cancelled && id) return Geolocation.clearWatch({ id });
            })
            .catch(issue => { if (!watch.cancelled) error(issue); });
        return watch;
    },
    clearWatch(watch) {
        watch.cancelled = true;
        if (watch.id) Geolocation.clearWatch({ id: watch.id }).catch(() => {});
    },
};
