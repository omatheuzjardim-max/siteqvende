
import { createApi } from 'unsplash-js';
import fetch from 'node-fetch';

// Polyfill for Unsplash SDK which expects global fetch
if (!global.fetch) {
  (global as any).fetch = fetch;
}

const unsplashKey = process.env.UNSPLASH_ACCESS_KEY;
let unsplash: any = null;

if (unsplashKey) {
  unsplash = createApi({
    accessKey: unsplashKey,
    fetch: fetch as any,
  });
}

export interface UnsplashImage {
  url: string;
  downloadUrl?: string; // For tracking downloads (Unsplash requirement)
  alt: string;
  credit: {
    name: string;
    link: string;
  };
}

function normalizeImageUrlKey(url?: string) {
  if (!url) return "";
  try {
    const parsed = new URL(url);
    return `${parsed.origin}${parsed.pathname}`.toLowerCase();
  } catch {
    return String(url).split("?")[0].split("#")[0].toLowerCase();
  }
}

/**
 * Searches for a high-quality, relevant image on Unsplash
 * Enforces landscape orientation and content filtering
 */
export async function searchUnsplashImage(
  query: string,
  tags: string[] = [],
  options?: { excludeUrls?: string[] }
): Promise<UnsplashImage | null> {
  const excluded = new Set((options?.excludeUrls || []).map(normalizeImageUrlKey).filter(Boolean));
  if (!unsplash) {
    console.warn("Unsplash API Key not found. Using fallback.");
    return getFallbackImage(query);
  }

  try {
    // Combine query with first tag for better context. Avoid over-truncating or results become generic.
    const searchTerms = `${query} ${tags[0] || ''}`.trim().substring(0, 80);
    
    const result = await unsplash.search.getPhotos({
      query: searchTerms,
      page: 1,
      perPage: 5, // Get a few to pick best? Or just random from top 5
      orientation: 'landscape',
      contentFilter: 'high',
    });

    if (result.errors) {
      console.error('Unsplash API error:', result.errors[0]);
      return getFallbackImage(query);
    }

    const photos = result.response.results;
    if (photos.length === 0) {
      console.log('No photos found on Unsplash for:', searchTerms);
      return getFallbackImage(query);
    }

    // Pick the most relevant (usually first, but we can randomize slightly to avoid same image for same query over time if cached)
    // For now, pick the first one.
    const photo = photos.find((p) => !excluded.has(normalizeImageUrlKey(p.urls?.regular))) || (excluded.size === 0 ? photos[0] : null);
    if (!photo) {
      console.log('Unsplash: only excluded photos found for:', searchTerms);
      return null;
    }

    return {
      url: photo.urls.regular,
      downloadUrl: photo.links.download_location,
      alt: photo.alt_description || query,
      credit: {
        name: photo.user.name,
        link: photo.user.links.html,
      }
    };

  } catch (error) {
    console.error('Unsplash search exception:', error);
    return getFallbackImage(query);
  }
}

/**
 * Returns a safe fallback image when Unsplash fails
 * Uses a reliable placeholder service for now, or local path logic if implemented
 */
function getFallbackImage(query: string): UnsplashImage {
  // TODO: Implement local library rotation
  // For now, use a clean placeholder with the topic text
  const safeText = encodeURIComponent(query.substring(0, 20));
  return {
    url: `https://placehold.co/1200x630/e2e8f0/1e293b.png?text=${safeText}`,
    alt: `Ilustração sobre ${query}`,
    credit: {
      name: "Site & Lead",
      link: "/"
    }
  };
}

/**
 * Trigger download event (Required by Unsplash API Guidelines)
 * Should be called when the image is actually "used" (saved to DB)
 */
export async function trackDownload(downloadLocation: string) {
  if (!unsplash || !downloadLocation) return;
  try {
    await unsplash.photos.trackDownload({
      downloadLocation,
    });
  } catch (e) {
    // Ignore tracking errors
  }
}
