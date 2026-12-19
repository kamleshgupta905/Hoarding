import { expect, it, vi } from 'vitest';
import { detectHoarding, drawHoardingBrackets } from './hoardingTarget';

function street() {
    const width = 480, height = 270;
    const data = new Uint8ClampedArray(width * height * 4).fill(224);
    const rect = (x, y, w, h, value) => {
        for (let row = y; row < y + h; row++) {
            const start = (row * width + x) * 4;
            data.fill(value, start, start + w * 4);
        }
    };
    rect(0, 157, width, 113, 97);
    rect(37, 0, 3, 220, 40);
    function board(x, y, w, h, skew = 0) {
        rect(x + Math.floor(w / 2), y + h, 4, 88, 45);
        for (let line = 0; line < h; line++) {
            const shift = Math.round(line * skew / h);
            rect(x + shift, y + line, w, 1, 40);
            if (line > h / 4 && line < 0.72 * h) {
                for (let j = 8; j < w - 8; j += 10) rect(x + j + shift, y + line, 5, 1, 157);
            }
        }
    }
    return { frame: { data, width, height }, board, rect };
}

it.each([[235, 57, 67, 47, -5], [78, 31, 144, 48, 3], [304, 73, 112, 64, 0]])(
    'tracks a board at (%i,%i) in the captured frame', (x, y, w, h, skew) => {
        const { frame, board } = street();
        board(x, y, w, h, skew);
        const target = detectHoarding(frame);
        expect(target).toHaveLength(4);
        const expected = [[x, y], [x + w, y], [x + w + skew, y + h], [x + skew, y + h]];
        target.forEach(([u, v], i) => {
            expect(Math.abs(u * frame.width - expected[i][0])).toBeLessThan(4);
            expect(Math.abs(v * frame.height - expected[i][1])).toBeLessThan(4);
        });
    },
);

it('leaves unrelated lines, blank frames and competing boards unmarked', () => {
    const { frame, board } = street();
    expect(detectHoarding(frame)).toBeNull();
    board(90, 42, 110, 55);
    board(291, 42, 110, 55);
    expect(detectHoarding(frame)).toBeNull();
    frame.data.fill(0);
    expect(detectHoarding(frame)).toBeNull();
    drawHoardingBrackets({}, 1440, 810, null);
});

it('scales both corners to the output photo and follows the perspective', () => {
    const ctx = Object.fromEntries(['moveTo', 'lineTo', 'save', 'restore', 'beginPath', 'stroke'].map(k => [k, vi.fn()]));
    drawHoardingBrackets(ctx, 1000, 600, [[0.65, 0.2], [0.85, 0.23], [0.84, 0.41], [0.64, 0.38]]);
    expect(ctx.moveTo).toHaveBeenCalledTimes(2);
    const [tl, left, br, bottom] = ctx.lineTo.mock.calls;
    expect(tl[0]).toBeLessThan(650);
    expect(tl[0]).toBeGreaterThan(639);
    expect(left[0]).toBeLessThan(tl[0]);
    expect(br[0]).toBeGreaterThan(840);
    expect(br[0]).toBeLessThan(851);
    expect(bottom[1]).toBeLessThan(br[1]);
    expect(ctx.restore).toHaveBeenCalledOnce();
});
