import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { festivalConfig } from '../../config/festivalConfig';

function upsertMeta(selector, createAttrs, content) {
  let el = document.querySelector(selector);
  if (!el) {
    el = document.createElement('meta');
    for (const [k, v] of Object.entries(createAttrs)) {
      el.setAttribute(k, v);
    }
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export default function RouteMeta({
  title,
  description,
  keywords,
  noIndex = false,
  schema = null,
}) {
  const location = useLocation();
  const serializedSchema = schema ? JSON.stringify(schema) : '';

  useEffect(() => {
    const fullTitle = title
      ? `${title} | SARVAM 2027 Coimbatore — EASA College of Engineering and Technology`
      : 'SARVAM 2027 | Intercollegiate Cultural Festival in Coimbatore — EASA College of Engineering and Technology (Autonomous)';
    document.title = fullTitle;

    const desc =
      description ||
      'SARVAM 2027 at EASA College of Engineering and Technology (Autonomous), Navakkarai, Coimbatore, Tamil Nadu — THE STAGE IS YOURS. 13 intercollegiate cultural, arts, film, gaming, and tech events.';

    const defaultKeywords = festivalConfig.seo.keywords.join(', ');
    const combinedKeywords = Array.isArray(keywords)
      ? [...keywords, ...festivalConfig.seo.keywords.slice(0, 8)].join(', ')
      : keywords
      ? `${keywords}, ${defaultKeywords}`
      : defaultKeywords;

    upsertMeta('meta[name="description"]', { name: 'description' }, desc);
    upsertMeta('meta[name="keywords"]', { name: 'keywords' }, combinedKeywords);

    const robotsContent = noIndex
      ? 'noindex, nofollow'
      : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
    upsertMeta('meta[name="robots"]', { name: 'robots' }, robotsContent);
    upsertMeta('meta[name="googlebot"]', { name: 'googlebot' }, robotsContent);

    const baseOrigin =
      typeof window !== 'undefined' && window.location.origin
        ? window.location.origin
        : festivalConfig.seo.siteUrl;
    const canonicalUrl = `${baseOrigin}${location.pathname}`;

    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.setAttribute('rel', 'canonical');
      document.head.appendChild(canonical);
    }
    canonical.setAttribute('href', canonicalUrl);

    upsertMeta('meta[property="og:title"]', { property: 'og:title' }, fullTitle);
    upsertMeta('meta[property="og:description"]', { property: 'og:description' }, desc);
    upsertMeta('meta[property="og:url"]', { property: 'og:url' }, canonicalUrl);
    upsertMeta('meta[name="twitter:title"]', { name: 'twitter:title' }, fullTitle);
    upsertMeta('meta[name="twitter:description"]', { name: 'twitter:description' }, desc);

    const scriptId = 'route-jsonld';
    let schemaTag = document.getElementById(scriptId);
    if (serializedSchema && !noIndex) {
      if (!schemaTag) {
        schemaTag = document.createElement('script');
        schemaTag.id = scriptId;
        schemaTag.type = 'application/ld+json';
        document.head.appendChild(schemaTag);
      }
      schemaTag.textContent = serializedSchema;
    } else if (schemaTag) {
      schemaTag.remove();
    }

    return () => {
      const existing = document.getElementById(scriptId);
      if (existing) existing.remove();
    };
  }, [title, description, keywords, noIndex, location.pathname, serializedSchema]);

  return null;
}
