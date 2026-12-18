// Company names (owner 2026-11-24): Admin keeps the main list; a shop may type a new one while adding a medicine. To
// stop "Square" / "SQUARE" / "Square Pharma" becoming three companies, a typed name is compared with the list first.

const NOISE = /\b(the|pharma|pharmaceuticals?|pharmaceutical|ltd|limited|laboratories|labs?|enterprise|industries|bd|bangladesh|co|company|plc)\b/g;

/** "Square Pharmaceuticals Ltd." → "square" — for comparing only, never shown. */
export const companyKey = (s) =>
    String(s || '')
        .toLowerCase()
        .replace(/[.,&()-]/g, ' ')
        .replace(NOISE, ' ')
        .replace(/\s+/g, '')
        .trim();

/** small typo distance (Levenshtein, capped) */
function near(a, b) {
    if (Math.abs(a.length - b.length) > 2) return false;
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++)
        for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length] <= (a.length > 5 ? 2 : 1);
}

/** The Admin company this typed name most likely means (same key, one starts the other, or a small typo) — or null. */
export function likelyCompany(typed, manufacturers = []) {
    const k = companyKey(typed);
    if (k.length < 2) return null;
    return (
        manufacturers.find((m) => companyKey(m.short) === k || companyKey(m.name) === k) ||
        manufacturers.find((m) => {
            const a = companyKey(m.short);
            return a && (a.startsWith(k) || k.startsWith(a));
        }) ||
        manufacturers.find((m) => near(companyKey(m.short), k)) ||
        null
    );
}

/** true when the name is already on Admin's list (exactly, by key) */
export const onCompanyList = (name, manufacturers = []) => manufacturers.some((m) => companyKey(m.short) === companyKey(name) || companyKey(m.name) === companyKey(name));
