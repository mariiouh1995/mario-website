import { useEffect, useRef } from 'react';

// Library clips have an 854 px "-mobile" copy next to them (about half the size).
const mobileCopy = (src: string) => (/\/library\/videos\/[a-z0-9-]+-v\d+\.mp4$/.test(src) ? src.replace(/\.mp4$/, '-mobile.mp4') : null);

/**
 * Muted background loop for page heroes. The server renders the canonical src and poster (the CMS
 * editor maps them to content fields) with preload="none", so nothing downloads before the page
 * decides: phones get the smaller copy, visitors who save data or prefer reduced motion keep the
 * poster. Inside the CMS preview the canonical file plays.
 */
export function HeroVideo({ src, poster, className = 'absolute inset-0 w-full h-full object-cover' }: { src: string; poster?: string; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const mobile = mobileCopy(src);
    if (mobile && window.parent === window && window.matchMedia('(max-width: 767px)').matches) video.src = mobile;
    video.muted = true;
    let visible = typeof IntersectionObserver === 'undefined';
    const syncPlayback = () => {
      if (!visible || document.hidden || connection?.saveData || motionPreference.matches || video.closest('[aria-hidden="true"]')) {
        video.pause();
        return;
      }
      video.play().catch(() => { /* Autoplay can be refused; the existing poster stays. */ });
    };
    const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
      visible = entries[0]?.isIntersecting === true;
      syncPlayback();
    });
    observer?.observe(video);
    // Radix hides the public app while a modal is open. Pause decorative video during form entry.
    const root = video.closest('#root');
    const modalObserver = root ? new MutationObserver(syncPlayback) : null;
    if(root) modalObserver?.observe(root,{attributes:true,attributeFilter:['aria-hidden']});
    document.addEventListener('visibilitychange',syncPlayback);
    motionPreference.addEventListener('change',syncPlayback);
    syncPlayback();
    return () => {
      observer?.disconnect(); modalObserver?.disconnect();
      document.removeEventListener('visibilitychange',syncPlayback);
      motionPreference.removeEventListener('change',syncPlayback);
      video.pause();
    };
  }, [src]);
  return <video ref={ref} loop muted playsInline preload="none" className={className} src={src} poster={poster} />;
}
