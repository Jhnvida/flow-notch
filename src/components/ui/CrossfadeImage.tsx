import { useEffect, useRef, useState } from "react";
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
    const currentSrcRef = useRef<string | null>(src);

    useEffect(() => {
        const prev = currentSrcRef.current;
        if (src === prev) return;
        currentSrcRef.current = src;

        if (!src) {
            setPreviousSrc(null);
            setCurrentSrc(null);
            setTransitioning(false);
            return;
        }

        if (prefersReducedMotion() || !prev) {
            setPreviousSrc(null);
            setCurrentSrc(src);
            setTransitioning(false);
            return;
        }

        setPreviousSrc(prev);
        setCurrentSrc(src);
        setTransitioning(true);
    }, [src]);

    useEffect(() => {
        if (!transitioning) return;
        let innerRaf = 0;
        const outerRaf = window.requestAnimationFrame(() => {
            innerRaf = window.requestAnimationFrame(() => {
                setTransitioning(false);
            });
        });
        return () => {
            window.cancelAnimationFrame(outerRaf);
            if (innerRaf) window.cancelAnimationFrame(innerRaf);
        };
    }, [transitioning, currentSrc]);

    useEffect(() => {
        if (!previousSrc) return;
        const timer = window.setTimeout(() => {
            setPreviousSrc(null);
        }, CROSSFADE_MS + 30);
        return () => window.clearTimeout(timer);
    }, [previousSrc]);

    if (!currentSrc && !previousSrc) return null;

    const targetOpacity = typeof imgStyle?.opacity === "number" ? imgStyle.opacity : 1;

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
                        transition: `opacity ${CROSSFADE_MS}ms var(--ease-fluid)`,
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
                        transition: `opacity ${CROSSFADE_MS}ms var(--ease-fluid)`,
                        willChange: "opacity",
                    }}
                />
            )}
        </span>
    );
}
