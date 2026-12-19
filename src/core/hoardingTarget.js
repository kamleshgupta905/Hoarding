// Local line detection on a reduced, upright camera frame. Coordinates stay in
// the photo's own space (independent of CSS cropping and screen orientation).
const clamp = (x, lo, hi) => Math.max(lo, Math.min(x, hi));

function edges({ data, width: w, height: h }) {
    const grey = new Uint8Array(w * h);
    for (let i = 0, j = 0; i < grey.length; i++, j += 4) {
        grey[i] = (data[j] + 2 * data[j + 1] + data[j + 2]) >> 2;
    }
    const vertical = new Uint8Array(w * h);
    const rows = [];
    for (let x = 2; x < w - 2; x++) {
        for (let y = 2; y < h * 0.83; y++) {
            const i = y * w + x;
            const dx = Math.abs(grey[i + 1] - grey[i - 1]);
            const dy = Math.abs(grey[i + w] - grey[i - w]);
            if (dx > 0.8 * dy) vertical[i] = dx;
            if (dy >= 14 && dy > dx && dy >= Math.abs(grey[i] - grey[i - 2 * w])
                && dy > Math.abs(grey[i + 2 * w] - grey[i])) rows.push({ x, y, dy });
        }
    }
    return { rows, vertical, grey };
}

// Vote for continuous horizontal runs, allowing perspective and short gaps
// (wires, tree branches). Sweep sparse edges in x order to bound memory.
function horizontalLines(rows, w, h) {
    const candidates = [];
    const size = h + 2 * w;
    const left = new Int16Array(size);
    const right = new Int16Array(size);
    const weight = new Float32Array(size);
    const minimum = Math.max(24, w * 0.075);
    for (let step = -10; step <= 10; step++) {
        const slope = step * 0.03;
        right.fill(-10);
        function close(k) {
            const length = right[k] - left[k] + 1;
            if (length < minimum || weight[k] < length * 0.56) return;
            candidates.push({ l: left[k], r: right[k], slope, intercept: k - w,
                strength: weight[k] / length, rank: weight[k] / Math.sqrt(length) * (1 - 0.65 * (k - w + slope * left[k]) / h) });
        }
        for (const { x, y, dy } of rows) {
            const center = y - Math.round(slope * x) + w;
            for (let k = center - 1; k <= center + 1; k++) {
                if (right[k] === x) continue;
                // Bridge a mounting post interrupting an otherwise solid edge.
                const gap = x - right[k];
                if (gap > 4 && (gap > 8 || weight[k] < (right[k] - left[k] + 1) * 1.16)) {
                    close(k);
                    left[k] = x;
                    weight[k] = 0;
                }
                weight[k] += (center === k ? 1 : 0.8) * Math.min(1.2, 0.55 + dy / 85);
                right[k] = x;
            }
        }
        for (let k = 0; k < size; k++) close(k);
    }
    candidates.sort((a, b) => b.rank - a.rank);
    const lines = [];
    for (const a of candidates) {
        if (!lines.some(b => Math.abs(at(a, a.l) - at(b, a.l)) < 3
            && Math.abs(at(a, a.r) - at(b, a.r)) < 3 && b.l < a.r && b.r > a.l)) lines.push(a);
        if (lines.length >= 50) break;
    }
    return lines;
}

const at = (line, x) => line.slope * x + line.intercept;

// Refine each corner by looking for a side that joins both detected runs.
// A pole or horizon alone must never be enough to draw a target.
function findSide(vertical, grey, w, top, bottom, key, height) {
    const start = Math.min(top[key], bottom[key]);
    const stop = Math.max(top[key], bottom[key]);
    const samples = Math.min(24, Math.floor(height) - 2);
    let best = 0, side;
    const min = Math.max(3, start - 5), max = Math.min(w - 4, stop + 5);
    const stride = Math.max(1, Math.ceil((max - min) / 22));
    for (let a = min; a <= max; a += stride) {
        const y = at(top, a);
        const span = Math.floor(height * 0.32);
        for (let b = Math.max(min, a - span); b <= Math.min(max, a + span); b += stride) {
            const end = at(bottom, b);
            if (y < 3 || end - y < 10) continue;
            let sum = 0, contrast = 0;
            for (let j = 1; j <= samples; j++) {
                const t = j / (samples + 1);
                const i = Math.round(y + (end - y) * t) * w + Math.round(a + (b - a) * t);
                const signal = Math.max(vertical[i], 0.8 * Math.max(vertical[i - 1], vertical[i + 1]));
                contrast += (grey[i - 3] - grey[i + 3]) || 0;
                if (signal > 12) sum += Math.min(1.15, 0.5 + signal / 90);
            }
            const strength = sum / samples + Math.min(100, Math.abs(contrast) / samples) / 340 - 0.2 * Math.abs(a - b) / height
                - 0.004 * (Math.abs(top[key] - a) + Math.abs(bottom[key] - b));
            if (strength > best) {
                best = strength;
                side = { top: [a, y], bottom: [b, end], strength };
            }
        }
    }
    return side;
}

export function detectHoarding(frame) {
    const { width: w, height: h } = frame;
    const { rows, vertical, grey } = edges(frame);
    if (!rows.length || rows.length > w * h * 0.145) return null;
    const lines = horizontalLines(rows, w, h);
    const pairs = [];
    const matches = [];
    for (const top of lines) {
        const width = top.r - top.l;
        const mid = (top.l + top.r) / 2;
        if (at(top, mid) > h * 0.52) continue;
        for (const bottom of lines) {
            const height = at(bottom, mid) - at(top, mid);
            if (height < Math.max(h * 0.065, 15) || width / height < 0.68 || width / height > 5.6
                || Math.abs(top.slope - bottom.slope) > 0.2 || at(bottom, mid) > h * 0.78
                || Math.abs(bottom.r - bottom.l - width) > width * 0.42
                || Math.max(Math.abs(top.l - bottom.l), Math.abs(top.r - bottom.r)) > height * 0.36 + 7 + width * 0.18) continue;
            if (Math.abs(top.slope - bottom.slope) * width > height * 0.46) continue;
            const skew = Math.abs(top.slope - bottom.slope);
            const rank = top.strength + bottom.strength - skew - at(top, mid) / h * 0.65
                - Math.abs(width - bottom.r + bottom.l) / width * 0.5;
            pairs.push({ top, bottom, height, mid, width, rank });
        }
    }
    pairs.sort((a, b) => b.rank - a.rank);
    // Limit work on cluttered streets, independent of how many edges were found.
    for (const { top, bottom, height, mid, width } of pairs.slice(0, 32)) {
        const left = findSide(vertical, grey, w, top, bottom, 'l', height);
        if (!left || left.strength < 0.31) continue;
        const right = findSide(vertical, grey, w, top, bottom, 'r', height);
        if (!right || right.strength < 0.31) continue;
        const corners = [left.top, right.top, right.bottom, left.bottom];
        if (right.top[0] - left.top[0] < width * 0.68 || right.bottom[0] - left.bottom[0] < width * 0.68) continue;
        let border = 0;
        for (const line of [top, bottom]) {
            let diff = 0;
            for (let j = 1; j <= 32; j++) {
                const x = Math.round(left.top[0] + (right.top[0] - left.top[0]) * j / 33);
                const i = Math.round(at(line, x)) * w + x;
                diff += (grey[i - w * 3] - grey[i + w * 3]) || 0;
            }
            border += Math.min(100, Math.abs(diff / 32)) / 180;
        }
        const score = border + top.strength + bottom.strength + left.strength + right.strength
            - Math.abs(top.slope - bottom.slope) * 2
            - Math.abs((right.top[0] - left.top[0]) - (right.bottom[0] - left.bottom[0])) / height
            + Math.min(0.35, width * height / (w * h) * 4)
            - at(top, mid) / h * 0.85;
        matches.push({ score, corners });
    }
    matches.sort((a, b) => b.score - a.score);
    const best = matches[0];
    if (!best || best.score < 4) return null;
    // Several lines can describe one board. A similarly strong candidate
    // elsewhere means we cannot tell which board the photographer intended.
    const [tl, , br] = best.corners;
    for (const other of matches.slice(1)) {
        if (other.score < best.score - 0.38) break;
        const [a, , b] = other.corners;
        if (Math.abs(a[0] + b[0] - tl[0] - br[0]) > (br[0] - tl[0]) * 0.75
            || Math.abs(a[1] + b[1] - tl[1] - br[1]) > (br[1] - tl[1]) * 0.75) return null;
    }
    return best.corners.map(([x, y]) => [x / w, y / h]);
}

// Follow the measured perspective. Keep both arms just outside the artwork.
export function drawHoardingBrackets(ctx, width, height, target) {
    if (!target || target.length !== 4) return;
    const points = target.map(([x, y]) => [x * width, y * height]);
    const stroke = clamp(width / 370, 2, 6);
    ctx.save();
    ctx.beginPath();
    for (const i of [0, 2]) {
        const [x, y] = points[i];
        const directions = [points[1], points[3]].map(([px, py]) => {
            const length = Math.hypot(px - x, py - y);
            return { dx: (px - x) / length, dy: (py - y) / length, length };
        });
        const [u, v] = directions;
        const pad = 1.8 * stroke;
        const cx = clamp(x - pad * (u.dx + v.dx), stroke, width - stroke);
        const cy = clamp(y - pad * (u.dy + v.dy), stroke, height - stroke);
        const arm = Math.min(u.length * 0.27, v.length * 0.27, width * 0.05) + pad;
        ctx.moveTo(cx + u.dx * arm, cy + u.dy * arm);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx + v.dx * arm, cy + v.dy * arm);
    }
    ctx.lineCap = 'square';
    ctx.strokeStyle = 'rgba(0,0,0,0.52)';
    ctx.lineWidth = stroke * 1.55;
    ctx.stroke();
    ctx.strokeStyle = '#ff3939';
    ctx.lineWidth = stroke;
    ctx.stroke();
    ctx.restore();
}
