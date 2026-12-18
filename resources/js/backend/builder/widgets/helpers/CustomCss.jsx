import BackgroundMotionLayer, {
    getBackgroundMotionClassName,
} from './BackgroundMotionLayer';
import BackgroundVideo from "./BackgroundVideo";
import {
    buildScopedCustomCss,
    getCustomCssAttributes,
    getCustomCssScopeClass,
} from './customCssUtils';
import { useInlineStyle } from "./useInlineStyle";

export const CustomCssStyle = ({ scopeId, customCSS }) => {
    const scopedCSS = buildScopedCustomCss(customCSS, scopeId);

    if (!scopedCSS) return null;

    return <style dangerouslySetInnerHTML={{ __html: scopedCSS }} />;
};

const CustomCss = ({ sectionId, settings, deviceType, children, className = '', disableContentPointerEvents: _disableContentPointerEvents = false }) => {
    const customCSS = settings?.customCSS?.trim();
    const customAttributes = getCustomCssAttributes(sectionId, settings);
    const scopeSelector = `.${getCustomCssScopeClass(sectionId)}`;
    const backgroundMotionClassName = getBackgroundMotionClassName(settings?.background);

    //style formatting
    const styles = useInlineStyle(settings, deviceType);

    // video background markup when background.type === 'video'
    const bg = settings?.background || {};
    const hasVideo = bg.type === 'video' && bg.video;

    return (
        <div
            id={customAttributes.id}
            className={`${customAttributes.className} ${backgroundMotionClassName} relative ${className}`}
            style={styles}
            {...customAttributes.data}
        >
            <CustomCssStyle scopeId={sectionId} customCSS={customCSS} />
            <BackgroundMotionLayer background={settings?.background} />

            {/* Render background video absolutely behind content */}
            {hasVideo ? <BackgroundVideo url={bg.video} source={bg.videoSource} poster={bg.poster}
                autoplay={Boolean(bg.autoplay)} loop={Boolean(bg.loop)} muted={Boolean(bg.muted)}
                playbackRate={bg.playbackRate} className="-z-10" /> : null}

            {bg.type !== 'none' && bg.overlayColor && ( <div className="absolute inset-0 -z-5" style={{ backgroundColor: bg.overlayColor, opacity: bg.overlayOpacity || 0 }} />)}

            {/* Hover background: set CSS variables so they override inline fallbacks in useInlineStyle */}

            {((bg.type !== 'none' && bg.hover) || settings?.textControl?.textHoverColor) && (
            <style>
                {(() => {
                let css = '';

                const className = `${scopeSelector}:hover`;
                // Hover Background
                if (bg.hover) {

                    css += `
                    ${className} {
                        transition: var(--bg-hover-transition, ${bg.hover.transition || 'background 0.3s ease'});
                    }
                    `;

                    // Color
                    if (bg.hover.type === 'color' && bg.hover.color && bg.hover.color !== undefined) {
                    css += `
                        ${className} {
                        --bg-color: ${bg.hover.color};
                        }
                    `;
                    }

                    // Image
                    if (bg.hover.type === 'image' && bg.hover.image) {
                    css += `
                        ${className} {
                        background-image: url('${bg.hover.image}');
                        background-size: cover;
                        background-position: center;
                        background-repeat: no-repeat;
                        }
                    `;
                    }

                    // Gradient
                    if (bg.hover.type === 'gradient' && bg.hover.gradient?.colors?.length) {
                    const stops = (bg.hover.gradient.colors || [])
                        .slice()
                        .sort((a, b) => a.stop - b.stop)
                        .map(c => `${c.color} ${c.stop}%`)
                        .join(', ');

                    const gradient =
                        bg.hover.gradient.type === 'radial'
                        ? `radial-gradient(circle at ${bg.hover.gradient.position || 'center'}, ${stops})`
                        : `linear-gradient(${bg.hover.gradient.angle || 180}deg, ${stops})`;

                    css += `
                        ${className} {
                        background-image: ${gradient};
                        background-color = undefined;
                        }
                    `;
                    }

                    // Blend Mode
                    if (bg.hover.blendMode) {
                    css += `
                        ${className} {
                        --bg-blend-mode: ${bg.hover.blendMode};
                        }
                    `;
                    }
                }

                // Hover Text Color
                if (settings?.textControl?.textHoverColor) {
                    css += `
                    ${className} {
                        --text-color: ${settings.textControl.textHoverColor};
                    }
                    `;
                }

                return css;
                })()}
            </style>
            )}

            <div className={`relative z-10 `}>{children}</div>
        </div>
    );
};

export default CustomCss;
