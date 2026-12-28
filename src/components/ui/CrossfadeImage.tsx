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

const CROSSFADE_MS = 200;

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
    const [transitioning, setTransitioning] = useState(false);

    useEffect(() => {
        if (src === currentSrc) return;

        if (!src) {
            setPreviousSrc(null);
            setCurrentSrc(null);
            setTransitioning(false);
            return;
        }

        if (prefersReducedMotion() || !currentSrc) {
            setPreviousSrc(null);
            setCurrentSrc(src);
            setTransitioning(false);
            return;
        }

        setPreviousSrc(currentSrc);
        setCurrentSrc(src);
        setTransitioning(true);

        const raf = window.requestAnimationFrame(() => {
            setTransitioning(false);
        });

        return () => {
            window.cancelAnimationFrame(raf);
        };
    }, [src, currentSrc]);

    useEffect(() => {
        if (!previousSrc) return;
        const timer = window.setTimeout(() => {
            setPreviousSrc(null);
        }, CROSSFADE_MS + 30);
        return () => window.clearTimeout(timer);
    }, [previousSrc]);

    if (!currentSrc && !previousSrc) return null;

    const targetOpacity = typeof imgStyle?.opacity === "number" ? imgStyle.opacity : 1;
    const reduced = prefersReducedMotion();

    return (
        <span className={`relative block overflow-hidden ${className}`} style={style}>
            {previousSrc && (
                <img
                    src={previousSrc}
                    alt=""
                    aria-hidden="true"
                    className={`absolute inset-0 ${imgClassName}`}
                    style={{
                        ...imgStyle,
                        opacity: transitioning ? targetOpacity : 0,
                        transition: `opacity ${CROSSFADE_MS}ms var(--ease-settle)`,
                        willChange: "opacity",
                    }}
                />
            )}
            {currentSrc && (
                <img
                    src={currentSrc}
                    alt={alt}
                    className={`relative block ${imgClassName}`}
                    style={{
                        ...imgStyle,
                        opacity: transitioning ? 0 : targetOpacity,
                        transform: !reduced && transitioning ? "scale(1.025)" : "scale(1)",
                        transition: `opacity ${CROSSFADE_MS}ms var(--ease-settle), transform ${CROSSFADE_MS}ms var(--ease-settle)`,
                        willChange: "opacity, transform",
                    }}
                />
            )}
        </span>
    );
}
