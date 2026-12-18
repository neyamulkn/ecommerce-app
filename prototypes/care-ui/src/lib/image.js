// Phone photo → small JPEG data URL (keeps the demo store light; the real app uploads the original privately).
export function shrinkImage(file, max = 360) {
    return new Promise((resolve) => {
        const r = new FileReader();
        r.onload = () => {
            const img = new Image();
            img.onload = () => {
                const k = Math.min(1, max / Math.max(img.width, img.height));
                const c = document.createElement('canvas');
                c.width = Math.round(img.width * k);
                c.height = Math.round(img.height * k);
                c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
                resolve(c.toDataURL('image/jpeg', 0.7));
            };
            img.onerror = () => resolve(null);
            img.src = r.result;
        };
        r.onerror = () => resolve(null);
        r.readAsDataURL(file);
    });
}
