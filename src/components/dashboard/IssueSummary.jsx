import { useEffect, useState, useSyncExternalStore } from 'react';
import { Activity } from 'lucide-react';
import { issueLabels, loadIssueSummary, localIssues, subscribeIssues } from '../../services/issueMonitor';

const sources = { staff: 'Staff Camera', desktop: 'Desktop', web: 'Web' };

export default function IssueSummary() {
    const local = useSyncExternalStore(subscribeIssues, localIssues);
    const [remote, setRemote] = useState(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let active = true, loading = false;
        const refresh = async () => {
            if (loading || document.hidden) return;
            loading = true;
            try {
                const rows = await loadIssueSummary();
                if (active) { setRemote(rows); setFailed(false); }
            } catch {
                if (active) setFailed(true);
            } finally { loading = false; }
        };
        refresh();
        const timer = setInterval(refresh, 60000);
        window.addEventListener('online', refresh);
        return () => {
            active = false;
            clearInterval(timer);
            window.removeEventListener('online', refresh);
        };
    }, []);

    const rows = new Map();
    for (const row of [...(remote || []), ...local]) {
        const key = row.source + row.code;
        if (!rows.has(key) || row.last > rows.get(key).last) rows.set(key, row);
    }

    return (
        <details className="issue-summary">
            <summary><Activity size={17} /> Error monitoring <span>{rows.size} recent</span></summary>
            <p>Last 7 days · Repeated alerts grouped by app and issue. No photos or location data.</p>
            {failed ? <p role="status">Cloud refresh failed. Showing the last available reports.</p>
                : !remote ? <p role="status">Checking reports…</p>
                : !rows.size && <p>No issues reported.</p>}
            {[...rows.values()].sort((a, b) => b.last - a.last).map(row => (
                <div key={row.source + row.code}>
                    <strong>{issueLabels[row.code]}</strong>
                    <p>{sources[row.source]} · {new Date(row.last).toLocaleString('en-IN')}
                        {row.pending ? ' · Local' : row.count > 1 ? ' · ' + row.count + ' reports' : ''}</p>
                </div>
            ))}
        </details>
    );
}
