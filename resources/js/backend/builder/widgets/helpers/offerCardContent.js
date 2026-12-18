const hasText = (value) => Boolean(String(value ?? '').trim());

export const getOfferCardContent = (item, imageFailed = false) => {
    const mode = item.contentType || 'both';
    const hasImage = hasText(item.image) && !imageFailed;
    const media = item.media || {};
    const hasMedia = mode !== 'image' && media.imageSource !== 'none' && hasText(media.image);
    const hasDetails = mode !== 'image' && (hasMedia || [item.title, item.description].some(hasText));
    const hasLink = hasText(item.buttonLink);
    const hasButton = hasText(item.buttonText) && hasLink;
    const canReveal = hasImage && hasDetails;
    const fullCard = item.linkBehavior === 'card' && !canReveal && hasLink;
    return { hasImage, hasMedia, hasDetails, hasButton, canReveal, fullCard };
};
