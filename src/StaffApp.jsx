import AppAutoUpdater from './components/AppAutoUpdater';
import { ToastProvider } from './components/ToastContext';
import StaffUpload from './pages/StaffUpload';

export default function StaffApp() {
    return (
        <ToastProvider>
            <AppAutoUpdater />
            <StaffUpload />
        </ToastProvider>
    );
}
