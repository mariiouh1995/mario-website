import { useState, useCallback, useEffect, useRef } from "react";
import { X, ChevronLeft, ChevronRight } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { imageSrcSet, imageUrl } from '../../content/media';

interface LightboxImage {
  src: string;
  alt: string;
}

interface LightboxProps {
  images: LightboxImage[];
  initialIndex?: number;
  open: boolean;
  onClose: () => void;
}

export function Lightbox({ images, initialIndex = 0, open, onClose }: LightboxProps) {
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const returnFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (open) setCurrentIndex(initialIndex);
  }, [open, initialIndex]);

  const goNext = useCallback(() => {
    setCurrentIndex((prev) => (prev + 1) % images.length);
  }, [images.length]);

  const goPrev = useCallback(() => {
    setCurrentIndex((prev) => (prev - 1 + images.length) % images.length);
  }, [images.length]);

  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") goNext();
      if (e.key === "ArrowLeft") goPrev();
    };
    document.addEventListener("keydown", handler);
    return () => {
      document.removeEventListener("keydown", handler);
    };
  }, [open, onClose, goNext, goPrev]);

  if (!open || images.length === 0) return null;

  return (
    <DialogPrimitive.Root open={open} onOpenChange={value => { if (!value) onClose(); }}>
    <DialogPrimitive.Portal>
    <AnimatePresence>
      {open && (
        <DialogPrimitive.Content asChild aria-describedby={undefined} onOpenAutoFocus={() => { returnFocus.current = document.activeElement as HTMLElement; }} onCloseAutoFocus={event => { event.preventDefault(); returnFocus.current?.focus(); }}>
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="fixed inset-0 z-[9999] flex items-center justify-center"
          onClick={onClose}
        >
          <DialogPrimitive.Title className="sr-only">Bildergalerie</DialogPrimitive.Title>
          {/* Backdrop */}
          <div className="absolute inset-0 bg-black/95" />

          {/* Close button */}
          <button
            onClick={onClose}
            className="absolute top-4 right-4 md:top-6 md:right-6 z-10 text-white/70 hover:text-white transition-colors bg-transparent border-none cursor-pointer p-2"
            aria-label="Close"
          >
            <X size={28} />
          </button>

          {/* Counter */}
          <div className="absolute top-4 left-4 md:top-6 md:left-6 z-10 text-white/50 text-[0.8rem]" style={{ fontWeight: 300 }}>
            {currentIndex + 1} / {images.length}
          </div>

          {/* Prev button */}
          {images.length > 1 && (
            <button
              onClick={(e) => { e.stopPropagation(); goPrev(); }}
              className="absolute left-2 md:left-6 z-10 text-white/50 hover:text-white transition-colors bg-transparent border-none cursor-pointer p-3"
              aria-label="Previous"
            >
              <ChevronLeft size={36} />
            </button>
          )}

          {/* Next button */}
          {images.length > 1 && (
            <button
              onClick={(e) => { e.stopPropagation(); goNext(); }}
              className="absolute right-2 md:right-6 z-10 text-white/50 hover:text-white transition-colors bg-transparent border-none cursor-pointer p-3"
              aria-label="Next"
            >
              <ChevronRight size={36} />
            </button>
          )}

          {/* Image */}
          <AnimatePresence mode="wait">
            <motion.div
              key={currentIndex}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.2 }}
              className="relative z-5 max-w-[92vw] max-h-[calc(100dvh-10rem)] flex items-center justify-center"
              onClick={(e) => e.stopPropagation()}
            >
              <img
                src={imageUrl(images[currentIndex].src, 2000)}
                srcSet={imageSrcSet(images[currentIndex].src)}
                sizes="92vw"
                alt={images[currentIndex].alt}
                className="max-w-full max-h-[calc(100dvh-10rem)] object-contain select-none"
                draggable={false}
              />
            </motion.div>
          </AnimatePresence>

          {/* Thumbnail strip */}
          {images.length > 1 && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 flex gap-2 overflow-x-auto max-w-[90vw] px-4 py-2">
              {images.map((img, i) => (
                <button
                  key={i}
                  aria-label={`Bild ${i + 1} anzeigen`}
                  aria-current={i === currentIndex ? 'true' : undefined}
                  onClick={(e) => { e.stopPropagation(); setCurrentIndex(i); }}
                  className={`shrink-0 w-12 h-12 md:w-16 md:h-16 overflow-hidden border-2 transition-all cursor-pointer bg-transparent p-0 ${
                    i === currentIndex ? "border-white opacity-100" : "border-transparent opacity-40 hover:opacity-70"
                  }`}
                >
                  <img
                    src={imageUrl(img.src, 160)}
                    alt={img.alt}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                </button>
              ))}
            </div>
          )}
        </motion.div>
        </DialogPrimitive.Content>
      )}
    </AnimatePresence>
    </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/** Hook for lightbox state */
export function useLightbox() {
  const [lightboxState, setLightboxState] = useState<{ open: boolean; index: number }>({
    open: false,
    index: 0,
  });

  const openLightbox = useCallback((index: number) => {
    setLightboxState({ open: true, index });
  }, []);

  const closeLightbox = useCallback(() => {
    setLightboxState({ open: false, index: 0 });
  }, []);

  return { ...lightboxState, openLightbox, closeLightbox };
}
