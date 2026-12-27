import { useEffect, useState } from "react";
import { prefersReducedMotion } from "../../styles/motion";

interface CrossfadeImageProps {
    src: string | null;
    alt?: string;
    className?: string;
    imgClassName?: string;
    style?: React.CSSProperties;
    imgStyle?: React.CSSProperties;
}

const CROSSFADE_MS = 180;

export function CrossfadeImage({
    src,
    alt = "",
    className = "",
    imgClassName = "h-full w-full object-cover",
    style,
    imgStyle,
}: CrossfadeImageProps) {
    const [currentSrc, setCurrentSrc] = useState<string | null>(src);
    const [previousSrc, setPreviousSrc] = useState<string | null>(null);
    const [fadingIn, setFadingIn] = useState(false);

    useEffect(() => {
        if (src === currentSrc) return;

        if (!src) {
            setPreviousSrc(null);
            setCurrentSrc(null);
            setFadingIn(false);
            return;
        }

        if (prefersReducedMotion() || !currentSrc) {
            setPreviousSrc(null);
            setCurrentSrc(src);
            setFadingIn(false);
            return;
        }

        setPreviousSrc(currentSrc);
        setCurrentSrc(src);
        setFadingIn(true);

        const raf = window.requestAnimationFrame(() => {
            setFadingIn(false);
        });
        const timer = window.setTimeout(() => {
            setPreviousSrc(null);
        }, CROSSFADE_MS + 20);

        return () => {
            window.cancelAnimationFrame(raf);
            window.clearTimeout(timer);
        };
    }, [src, currentSrc]);

    if (!currentSrc && !previousSrc) return null;

    return (
        <span className={`relative block overflow-hidden ${className}`} style={style}>
            {previousSrc && (
                <img
                    src={previousSrc}
                    alt=""
                    aria-hidden="true"
                    className={`absolute inset-0 ${imgClassName}`}
                    style={imgStyle}
                />
            )}
            {currentSrc && (
                <img
                    src={currentSrc}
                    alt={alt}
                    className={`relative block ${imgClassName}`}
                    style={{
                        ...imgStyle,
                        opacity: fadingIn ? 0 : (imgStyle?.opacity ?? 1),
                        transition: `opacity ${CROSSFADE_MS}ms ease-out`,
                        willChange: "opacity",
                    }}
                />
            )}
        </span>
    );
}
