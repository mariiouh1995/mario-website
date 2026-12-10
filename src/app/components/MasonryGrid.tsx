import { useCallback, type CSSProperties } from "react";
import { motion } from "motion/react";
import { SectionReveal } from "./SectionReveal";
import { imageSrcSet, imageUrl } from "../../content/media";

interface GalleryImage {
  src: string;
  alt: string;
  category?: string;
  tall?: boolean;
}

interface MasonryGridProps {
  images: GalleryImage[];
  openLightbox: (index: number) => void;
  /** How many items are in the "first page" for staggered animation */
  initialPageSize?: number;
  columns?: { mobile: number; tablet: number; desktop: number };
  gap?: number;
}

export function MasonryGrid({
  images,
  openLightbox,
  initialPageSize = 20,
  columns: colConfig = { mobile: 2, tablet: 2, desktop: 3 },
  gap = 12,
}: MasonryGridProps) {
  // Column breakpoints match the md/lg classes on the grid below.
  const sizes = `(min-width: 1024px) ${Math.ceil(100 / colConfig.desktop)}vw, (min-width: 768px) ${Math.ceil(100 / colConfig.tablet)}vw, ${Math.ceil(100 / colConfig.mobile)}vw`;
  const renderItem = useCallback(
    (img: GalleryImage, itemIdx: number) => {
      if (!img) return null;

      return (
        <div
          key={`${img.src}-${itemIdx}`}
          className="break-inside-avoid"
          style={{ marginBottom: gap }}
        >
          <SectionReveal
            delay={itemIdx < initialPageSize ? Math.min(itemIdx * 0.04, 0.4) : 0}
          >
            <motion.button
              type="button"
              aria-label={`Bild öffnen: ${img.alt}`}
              className="overflow-hidden cursor-pointer block w-full border-none p-0 text-left"
              onClick={() => openLightbox(itemIdx)}
              whileHover={{ scale: 0.98 }}
              transition={{ duration: 0.3 }}
            >
              <div>
                <img
                  data-cms-gallery-image={img.src}
                  src={imageUrl(img.src, 800)}
                  srcSet={imageSrcSet(img.src)}
                  sizes={sizes}
                  alt={img.alt}
                  loading="lazy"
                  className="w-full block"
                  style={{ display: "block" }}
                  onError={(e) => {
                    const parent = e.currentTarget.closest(".break-inside-avoid") as HTMLElement;
                    if (parent) parent.style.display = "none";
                  }}
                />
              </div>
            </motion.button>
          </SectionReveal>
        </div>
      );
    },
    [openLightbox, initialPageSize, gap, sizes]
  );

  return (
    <div className="columns-[var(--gallery-mobile)] md:columns-[var(--gallery-tablet)] lg:columns-[var(--gallery-desktop)]" style={{ '--gallery-mobile': colConfig.mobile, '--gallery-tablet': colConfig.tablet, '--gallery-desktop': colConfig.desktop, columnGap: gap } as CSSProperties}>
      {images.map((img, i) => renderItem(img, i))}
    </div>
  );
}
