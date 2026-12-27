import { useEffect } from 'react';

// Shorter than this, the art gets smaller and there are fewer answers to pick from.
const SHORT_PX = 720;

/**
 * Keeps the page as tall as what's visible, so an iPhone keyboard doesn't cover the sentence. Also
 * marks short screens for `short:` styles, but not ones that are only short because of a keyboard.
 */
export function usePageSize() {
  useEffect(() => {
    const view = window.visualViewport;
    const page = document.documentElement;
    let width = 0;
    let tallest = 0;
    const fit = () => {
      if (width !== window.innerWidth) tallest = 0;
      width = window.innerWidth;
      const height = view?.height ?? window.innerHeight;
      tallest = Math.max(tallest, height);
      page.classList.toggle('short', tallest < SHORT_PX);
      // Zooming in also changes the height, and shouldn't squash the page.
      if (!view || view.scale > 1.01) return;
      page.style.setProperty('--app-height', `${height}px`);
      window.scrollTo(0, 0);
    };
    fit();
    const target = view ?? window;
    target.addEventListener('resize', fit);
    return () => target.removeEventListener('resize', fit);
  }, []);
}
