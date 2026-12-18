// A small REAL QR code encoder (byte mode, error correction L, versions 1–10 ≈ up to 270 ASCII characters) — enough
// for a link like http://192.168.0.105:5190/#/tour that a phone camera can open. (doctor/lib.js `qrCells` only draws a
// QR-looking demo pattern; it does not scan.) Follows the ISO/IEC 18004 construction (same steps as Nayuki's encoder).
// qrMatrix(text) → boolean[][] (true = dark), or null if the text is too long.

const ECC_PER_BLOCK = [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18]; // level L, versions 1–10
const NUM_BLOCKS = [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4];

const gfMul = (x, y) => {
    let z = 0;
    for (let i = 7; i >= 0; i--) {
        z = (z << 1) ^ ((z >>> 7) * 0x11d);
        z ^= ((y >>> i) & 1) * x;
    }
    return z & 0xff;
};
function rsDivisor(degree) {
    const res = new Array(degree).fill(0);
    res[degree - 1] = 1;
    let root = 1;
    for (let i = 0; i < degree; i++) {
        for (let j = 0; j < res.length; j++) {
            res[j] = gfMul(res[j], root);
            if (j + 1 < res.length) res[j] ^= res[j + 1];
        }
        root = gfMul(root, 0x02);
    }
    return res;
}
function rsRemainder(data, divisor) {
    const res = divisor.map(() => 0);
    for (const b of data) {
        const factor = b ^ res.shift();
        res.push(0);
        divisor.forEach((coef, i) => (res[i] ^= gfMul(coef, factor)));
    }
    return res;
}
const rawModules = (ver) => {
    let r = (16 * ver + 128) * ver + 64;
    if (ver >= 2) {
        const na = Math.floor(ver / 7) + 2;
        r -= (25 * na - 10) * na - 55;
        if (ver >= 7) r -= 36;
    }
    return r;
};
const dataCodewords = (ver) => Math.floor(rawModules(ver) / 8) - ECC_PER_BLOCK[ver] * NUM_BLOCKS[ver];
const alignPositions = (ver, size) => {
    if (ver === 1) return [];
    const na = Math.floor(ver / 7) + 2;
    const step = Math.ceil((ver * 4 + 4) / (na * 2 - 2)) * 2;
    const res = [6];
    for (let pos = size - 7; res.length < na; pos -= step) res.splice(1, 0, pos);
    return res;
};

const MASKS = [
    (x, y) => (x + y) % 2 === 0,
    (x, y) => y % 2 === 0,
    (x) => x % 3 === 0,
    (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
    (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
    (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
    (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

export function qrMatrix(text) {
    const bytes = [...new TextEncoder().encode(String(text))];
    let ver = 0;
    for (let v = 1; v <= 10; v++) {
        const need = 4 + (v <= 9 ? 8 : 16) + bytes.length * 8;
        if (need <= dataCodewords(v) * 8) {
            ver = v;
            break;
        }
    }
    if (!ver) return null;

    // 1) data bits: mode 0100 (byte) + count + bytes + terminator + pad
    const bits = [];
    const put = (val, len) => {
        for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    };
    put(4, 4);
    put(bytes.length, ver <= 9 ? 8 : 16);
    bytes.forEach((b) => put(b, 8));
    const cap = dataCodewords(ver) * 8;
    put(0, Math.min(4, cap - bits.length));
    put(0, (8 - (bits.length % 8)) % 8);
    for (let pad = 0xec; bits.length < cap; pad ^= 0xec ^ 0x11) put(pad, 8);
    const data = [];
    for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));

    // 2) split into blocks, add Reed–Solomon error correction, interleave
    const nb = NUM_BLOCKS[ver];
    const eccLen = ECC_PER_BLOCK[ver];
    const raw = Math.floor(rawModules(ver) / 8);
    const numShort = nb - (raw % nb);
    const shortLen = Math.floor(raw / nb);
    const div = rsDivisor(eccLen);
    const blocks = [];
    for (let i = 0, k = 0; i < nb; i++) {
        const dat = data.slice(k, k + shortLen - eccLen + (i < numShort ? 0 : 1));
        k += dat.length;
        const ecc = rsRemainder(dat, div);
        if (i < numShort) dat.push(0);
        blocks.push(dat.concat(ecc));
    }
    const all = [];
    for (let i = 0; i < blocks[0].length; i++) {
        blocks.forEach((b, j) => {
            if (i !== shortLen - eccLen || j >= numShort) all.push(b[i]);
        });
    }

    // 3) function patterns
    const size = ver * 4 + 17;
    const mod = Array.from({ length: size }, () => new Array(size).fill(false));
    const fn = Array.from({ length: size }, () => new Array(size).fill(false));
    const setF = (x, y, dark) => {
        mod[y][x] = dark;
        fn[y][x] = true;
    };
    for (let i = 0; i < size; i++) {
        setF(6, i, i % 2 === 0);
        setF(i, 6, i % 2 === 0);
    }
    const finder = (cx, cy) => {
        for (let dy = -4; dy <= 4; dy++)
            for (let dx = -4; dx <= 4; dx++) {
                const d = Math.max(Math.abs(dx), Math.abs(dy));
                const x = cx + dx;
                const y = cy + dy;
                if (x >= 0 && x < size && y >= 0 && y < size) setF(x, y, d !== 2 && d !== 4);
            }
    };
    finder(3, 3);
    finder(size - 4, 3);
    finder(3, size - 4);
    const ap = alignPositions(ver, size);
    ap.forEach((ay, i) =>
        ap.forEach((ax, j) => {
            const last = ap.length - 1;
            if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
            for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) setF(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
        }),
    );
    const drawFormat = (mask) => {
        const d = (1 << 3) | mask; // level L = 01
        let rem = d;
        for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
        const b = ((d << 10) | rem) ^ 0x5412;
        const bit = (i) => ((b >>> i) & 1) === 1;
        for (let i = 0; i <= 5; i++) setF(8, i, bit(i));
        setF(8, 7, bit(6));
        setF(8, 8, bit(7));
        setF(7, 8, bit(8));
        for (let i = 9; i < 15; i++) setF(14 - i, 8, bit(i));
        for (let i = 0; i < 8; i++) setF(size - 1 - i, 8, bit(i));
        for (let i = 8; i < 15; i++) setF(8, size - 15 + i, bit(i));
        setF(8, size - 8, true);
    };
    drawFormat(0); // reserve the area
    if (ver >= 7) {
        let rem = ver;
        for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
        const b = (ver << 12) | rem;
        for (let i = 0; i < 18; i++) {
            const dark = ((b >>> i) & 1) === 1;
            const a = size - 11 + (i % 3);
            const c = Math.floor(i / 3);
            setF(a, c, dark);
            setF(c, a, dark);
        }
    }

    // 4) codewords in the zig-zag order
    let bi = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
        if (right === 6) right = 5;
        for (let v = 0; v < size; v++) {
            for (let j = 0; j < 2; j++) {
                const x = right - j;
                const up = ((right + 1) & 2) === 0;
                const y = up ? size - 1 - v : v;
                if (!fn[y][x] && bi < all.length * 8) {
                    mod[y][x] = ((all[bi >>> 3] >>> (7 - (bi & 7))) & 1) === 1;
                    bi++;
                }
            }
        }
    }

    // 5) pick the mask with the lowest penalty (runs, 2×2 blocks, dark balance)
    const apply = (m) => {
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fn[y][x] && MASKS[m](x, y)) mod[y][x] = !mod[y][x];
    };
    const penalty = () => {
        let p = 0;
        for (let pass = 0; pass < 2; pass++) {
            for (let a = 0; a < size; a++) {
                let run = 1;
                for (let b = 1; b < size; b++) {
                    const cur = pass ? mod[b][a] : mod[a][b];
                    const prev = pass ? mod[b - 1][a] : mod[a][b - 1];
                    if (cur === prev) {
                        run++;
                        if (run === 5) p += 3;
                        else if (run > 5) p++;
                    } else run = 1;
                }
            }
        }
        for (let y = 0; y < size - 1; y++) for (let x = 0; x < size - 1; x++) if (mod[y][x] === mod[y][x + 1] && mod[y][x] === mod[y + 1][x] && mod[y][x] === mod[y + 1][x + 1]) p += 3;
        const dark = mod.flat().filter(Boolean).length;
        p += Math.floor(Math.abs((dark * 20) / (size * size) - 10)) * 10;
        return p;
    };
    let best = 0;
    let bestP = Infinity;
    for (let m = 0; m < 8; m++) {
        apply(m);
        drawFormat(m);
        const p = penalty();
        if (p < bestP) {
            bestP = p;
            best = m;
        }
        apply(m); // undo (XOR again)
    }
    apply(best);
    drawFormat(best);
    return mod;
}
