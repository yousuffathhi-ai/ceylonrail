import { useEffect } from 'react';
import { NavTab } from '../components/common/BottomNav';

export interface SEOConfig {
  title?: string;
  description?: string;
  canonicalUrl?: string;
  imageUrl?: string;
  type?: string;
  activeTab?: NavTab;
  keywords?: string[];
  customSchema?: Record<string, unknown>;
}

export const BASE_URL = 'https://ceylonrail.vercel.app';

export const TAB_SEO_METADATA: Record<
  NavTab,
  {
    title: string;
    description: string;
    path: string;
    imageUrl: string;
    keywords: string[];
    schemaType: string;
  }
> = {
  home: {
    title: 'Ceylon Rail – Sri Lanka Railways Train Schedules & Timetable',
    description:
      'Official Sri Lanka Railways timetable & live train companion. Search daily schedules, accurate distance-based fares, station weather, hill country scenic routes, and Colombo Fort departures.',
    path: '/',
    imageUrl: `${BASE_URL}/images/ella.jpeg`,
    keywords: [
      'Sri Lanka Railways',
      'train timetable',
      'train schedules',
      'Colombo Fort departures',
      'Ella Odyssey',
      'Kandy to Ella train',
      'Ceylon Rail',
    ],
    schemaType: 'WebApplication',
  },
  search: {
    title: 'Search Trains & Timetables – Ceylon Rail (Sri Lanka Railways)',
    description:
      'Search all Sri Lanka Railways train schedules by station and line. View departure times, stops, seat classes, and estimated ticket fares across Sri Lanka.',
    path: '/search',
    imageUrl: `${BASE_URL}/images/nanuoya.jpeg`,
    keywords: [
      'search train schedules',
      'Sri Lanka train timetable',
      'railway ticket prices',
      'Main Line trains',
      'Coastal Line timetable',
      'Northern Line trains',
    ],
    schemaType: 'SearchAction',
  },
  'route-map': {
    title: 'Interactive Route Map & Station Elevations – Ceylon Rail',
    description:
      'Explore the complete Sri Lanka rail network with official operating regions (Colombo, Nawalapitiya, Anuradhapura), station elevations, and track mileage.',
    path: '/route-map',
    imageUrl: `${BASE_URL}/images/kandy.jpeg`,
    keywords: [
      'Sri Lanka railway map',
      'railway stations elevation',
      'Pattipola summit',
      'Main Line map',
      'Coastal Line track',
      'Nawalapitiya region',
    ],
    schemaType: 'Map',
  },
  map: {
    title: 'Interactive Route Map & Station Elevations – Ceylon Rail',
    description:
      'Explore the complete Sri Lanka rail network with official operating regions (Colombo, Nawalapitiya, Anuradhapura), station elevations, and track mileage.',
    path: '/route-map',
    imageUrl: `${BASE_URL}/images/kandy.jpeg`,
    keywords: [
      'Sri Lanka railway map',
      'railway stations elevation',
      'Pattipola summit',
      'Main Line map',
      'Coastal Line track',
      'Nawalapitiya region',
    ],
    schemaType: 'Map',
  },
  apps: {
    title: 'Official Railway Apps & Passenger Services – Ceylon Rail',
    description:
      'Access official Sri Lanka Railways mobile apps, online seat reservation portals, parcel tracking, railway helplines, and passenger safety tools.',
    path: '/apps',
    imageUrl: `${BASE_URL}/logo.png`,
    keywords: [
      'Sri Lanka railway apps',
      'seat reservation SLR',
      'railway hotline 1971',
      'train tracking Sri Lanka',
      'official SLR portal',
    ],
    schemaType: 'CollectionPage',
  },
  heritage: {
    title: 'Legendary Trains & SLR Heritage Archive – Ceylon Rail',
    description:
      'Discover historical locomotives, famous scenic expresses (Viceroy Special, Yal Devi, Udarata Menike, Podi Menike), and the 1864 legacy of Ceylon Government Railway.',
    path: '/heritage',
    imageUrl: `${BASE_URL}/images/yaldevi.jpeg`,
    keywords: [
      'Ceylon Government Railway history',
      'Yal Devi history',
      'Udarata Menike',
      'steam locomotives Sri Lanka',
      'Nine Arch Bridge history',
      'Viceroy Special',
    ],
    schemaType: 'Article',
  },
  history: {
    title: 'Legendary Trains & SLR Heritage Archive – Ceylon Rail',
    description:
      'Discover historical locomotives, famous scenic expresses (Viceroy Special, Yal Devi, Udarata Menike, Podi Menike), and the 1864 legacy of Ceylon Government Railway.',
    path: '/heritage',
    imageUrl: `${BASE_URL}/images/yaldevi.jpeg`,
    keywords: [
      'Ceylon Government Railway history',
      'Yal Devi history',
      'Udarata Menike',
      'steam locomotives Sri Lanka',
      'Nine Arch Bridge history',
      'Viceroy Special',
    ],
    schemaType: 'Article',
  },
  saved: {
    title: 'Saved Schedules & Offline Bookmarks – Ceylon Rail',
    description:
      'Quick access to your saved train itineraries, personalized departure reminders, and offline timetable bookmarks on Ceylon Rail.',
    path: '/saved',
    imageUrl: `${BASE_URL}/logo.png`,
    keywords: [
      'saved trains',
      'Sri Lanka train offline timetable',
      'departure alerts',
      'saved railway schedules',
    ],
    schemaType: 'WebPage',
  },
};

/**
 * Helper to update or create an HTML meta tag
 */
function setMetaTag(selector: string, attrName: string, attrValue: string, content: string) {
  if (typeof document === 'undefined') return;
  let element = document.head.querySelector(selector) as HTMLMetaElement | null;
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attrName, attrValue);
    document.head.appendChild(element);
  }
  element.setAttribute('content', content);
}

/**
 * Helper to update or create canonical link tag
 */
function setCanonicalTag(url: string) {
  if (typeof document === 'undefined') return;
  let canonical = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.setAttribute('rel', 'canonical');
    document.head.appendChild(canonical);
  }
  canonical.setAttribute('href', url);
}

/**
 * Helper to update or create dynamic JSON-LD structured data tag
 */
function setJsonLdScript(schemaId: string, data: Record<string, unknown>) {
  if (typeof document === 'undefined') return;
  let script = document.getElementById(schemaId) as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = schemaId;
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.text = JSON.stringify(data);
}

/**
 * Custom React Hook for Dynamic SEO & Metadata Management
 */
export function useSEO(config: SEOConfig = {}) {
  const {
    activeTab = 'home',
    title: customTitle,
    description: customDesc,
    canonicalUrl: customCanonical,
    imageUrl: customImage,
    type = 'website',
    keywords: customKeywords,
    customSchema,
  } = config;

  useEffect(() => {
    const tabMeta = TAB_SEO_METADATA[activeTab] || TAB_SEO_METADATA.home;

    const title = customTitle || tabMeta.title;
    const description = customDesc || tabMeta.description;
    const url = customCanonical || `${BASE_URL}${tabMeta.path === '/' ? '' : tabMeta.path}`;
    const imageUrl = customImage || tabMeta.imageUrl;
    const keywords = customKeywords || tabMeta.keywords;

    // 1. Update Document Title
    document.title = title;

    // 2. Standard Meta Tags
    setMetaTag('meta[name="description"]', 'name', 'description', description);
    setMetaTag('meta[name="keywords"]', 'name', 'keywords', keywords.join(', '));

    // 3. Open Graph (OG) Tags
    setMetaTag('meta[property="og:title"]', 'property', 'og:title', title);
    setMetaTag('meta[property="og:description"]', 'property', 'og:description', description);
    setMetaTag('meta[property="og:url"]', 'property', 'og:url', url);
    setMetaTag('meta[property="og:image"]', 'property', 'og:image', imageUrl);
    setMetaTag('meta[property="og:type"]', 'property', 'og:type', type);
    setMetaTag('meta[property="og:site_name"]', 'property', 'og:site_name', 'Ceylon Rail');

    // 4. Twitter Cards
    setMetaTag('meta[name="twitter:card"]', 'name', 'twitter:card', 'summary_large_image');
    setMetaTag('meta[name="twitter:title"]', 'name', 'twitter:title', title);
    setMetaTag('meta[name="twitter:description"]', 'name', 'twitter:description', description);
    setMetaTag('meta[name="twitter:image"]', 'name', 'twitter:image', imageUrl);

    // 5. Canonical Link
    setCanonicalTag(url);

    // 6. Dynamic JSON-LD Structured Data
    const structuredData = customSchema || {
      '@context': 'https://schema.org',
      '@type': tabMeta.schemaType || 'WebApplication',
      name: title,
      description: description,
      url: url,
      image: imageUrl,
      applicationCategory: 'TravelApplication',
      operatingSystem: 'All',
      inLanguage: ['en', 'si', 'ta'],
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'LKR',
        availability: 'https://schema.org/InStock',
      },
      provider: {
        '@type': 'Organization',
        name: 'Ceylon Rail',
        url: BASE_URL,
        logo: `${BASE_URL}/logo.png`,
      },
    };

    setJsonLdScript('ceylon-rail-tab-schema', structuredData);
  }, [activeTab, customTitle, customDesc, customCanonical, customImage, type, customKeywords, customSchema]);
}
