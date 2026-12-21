import type { Airport } from '../types/efb';

export const AIRPORT_WIKI_TITLES: Record<string, string> = {
  // EU (15)
  EDDP: 'Leipzig/Halle_Airport',
  EGNX: 'East_Midlands_Airport',
  EDDF: 'Frankfurt_Airport',
  EDDK: 'Cologne_Bonn_Airport',
  ELLX: 'Luxembourg_Airport',
  EHAM: 'Amsterdam_Airport_Schiphol',
  LFPG: 'Charles_de_Gaulle_Airport',
  EGLL: 'Heathrow_Airport',
  EBLG: 'Liège_Airport',
  LIMC: 'Milan_Malpensa_Airport',
  LTFM: 'Istanbul_Airport',
  LEMD: 'Adolfo_Suárez_Madrid–Barajas_Airport',
  LSZH: 'Zurich_Airport',
  LOWW: 'Vienna_International_Airport',
  EKCH: 'Copenhagen_Airport',
  // ME (5)
  OMDW: 'Al_Maktoum_International_Airport',
  OMDB: 'Dubai_International_Airport',
  OTHH: 'Hamad_International_Airport',
  OBBI: 'Bahrain_International_Airport',
  OERK: 'King_Khalid_International_Airport',
  // APAC (11)
  VHHH: 'Hong_Kong_International_Airport',
  RJAA: 'Narita_International_Airport',
  RKSI: 'Incheon_International_Airport',
  ZSPD: 'Shanghai_Pudong_International_Airport',
  WSSS: 'Singapore_Changi_Airport',
  RCTP: 'Taiwan_Taoyuan_International_Airport',
  VTBS: 'Suvarnabhumi_Airport',
  VIDP: 'Indira_Gandhi_International_Airport',
  VABB: 'Chhatrapati_Shivaji_Maharaj_International_Airport',
  VOBL: 'Kempegowda_International_Airport',
  VOMM: 'Chennai_International_Airport',
  // NA (15)
  KMEM: 'Memphis_International_Airport',
  KSDF: 'Louisville_Muhammad_Ali_International_Airport',
  PANC: 'Ted_Stevens_Anchorage_International_Airport',
  KORD: "O'Hare_International_Airport",
  KMIA: 'Miami_International_Airport',
  KCVG: 'Cincinnati/Northern_Kentucky_International_Airport',
  KLAX: 'Los_Angeles_International_Airport',
  KIAH: 'George_Bush_Intercontinental_Airport',
  KJFK: 'John_F._Kennedy_International_Airport',
  KATL: 'Hartsfield–Jackson_Atlanta_International_Airport',
  KDFW: 'Dallas_Fort_Worth_International_Airport',
  KSEA: 'Seattle–Tacoma_International_Airport',
  CYYZ: 'Toronto_Pearson_International_Airport',
  CYVR: 'Vancouver_International_Airport',
  MMMX: 'Mexico_City_International_Airport',
  // SA (3)
  SBGR: 'São_Paulo/Guarulhos_International_Airport',
  SCEL: 'Arturo_Merino_Benítez_International_Airport',
  SKBO: 'El_Dorado_International_Airport',
  // AF (2)
  HECA: 'Cairo_International_Airport',
  FAOR: 'O._R._Tambo_International_Airport',
  // OC (2)
  YSSY: 'Sydney_Airport',
  NZAA: 'Auckland_Airport',
};

export interface AirportPhotoResult {
  url: string;
  pageUrl: string;
  caption?: string;
}

export interface MetarResult {
  raw: string;
  fetchedAt: number;
  category?: 'VFR' | 'MVFR' | 'IFR' | 'LIFR';
  wind?: string;
  tempDew?: string;
  qnh?: string;
}

const photoCache = new Map<string, AirportPhotoResult | null>();
const metarCache = new Map<string, MetarResult>();
const METAR_TTL_MS = 120_000;

const BAD_IMAGE_RE =
  /(logo|wordmark|map|flag|diagram|chart|seal|coat[_\s-]?of[_\s-]?arms|icon|locator|location|plan\b|route|sketch|badge|emblem|symbol|plaque|poster|menu|restaurant|toilet|bathroom|restroom|sentinel-2|19[0-7]\d|hudson|wildcat|lockheed|vintage|historic|wwii|ww2|raf[_\s-]|air[_\s-]?force[_\s-]?operations|accident|crash|incident)/i;

const GOOD_IMAGE_RE =
  /(aerial|terminal|apron|runway|tarmac|tower|exterior|overview|concourse|hangar|airport|airfield|gate|view|ramp|cargo)/i;

const PREFERRED_HERO_RE = /(aerial|terminal|exterior|overview|apron|runway|tarmac|tower)/i;

function normalizeWikiUrl(src?: string): string | null {
  if (!src) return null;
  if (src.startsWith('//')) return `https:${src}`;
  return src;
}

interface MediaListItem {
  title?: string;
  type?: string;
  caption?: { text?: string };
  srcset?: { src?: string; scale?: string }[];
}

function pickBestMediaPhoto(items: MediaListItem[], airport: Airport): AirportPhotoResult | null {
  const candidates: { score: number; url: string; caption?: string }[] = [];

  for (const item of items) {
    if (item.type !== 'image') continue;
    const title = item.title || '';
    const caption = item.caption?.text?.trim() || '';
    if (!/\.(jpe?g|webp)$/i.test(title)) continue;
    const haystack = `${title} ${caption}`;
    if (BAD_IMAGE_RE.test(haystack)) continue;

    const src = item.srcset?.[item.srcset.length - 1]?.src || item.srcset?.[0]?.src;
    const normalized = normalizeWikiUrl(src);
    if (!normalized) continue;

    let score = 0;
    if (PREFERRED_HERO_RE.test(haystack)) score += 6;
    if (GOOD_IMAGE_RE.test(haystack)) score += 3;
    if (title.toLowerCase().includes('interior')) score -= 1;
    if (
      haystack.toLowerCase().includes(airport.icao.toLowerCase()) ||
      haystack.toLowerCase().includes(airport.iata.toLowerCase())
    ) {
      score += 2;
    }
    const cityToken = airport.city.split(',')[0].trim().toLowerCase();
    if (cityToken && haystack.toLowerCase().includes(cityToken)) score += 1;

    candidates.push({
      score,
      url: normalized,
      caption: caption || undefined,
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  if (candidates.length === 0) return null;
  return {
    url: candidates[0].url,
    pageUrl: `https://en.wikipedia.org/wiki/${encodeURIComponent(
      AIRPORT_WIKI_TITLES[airport.icao] || `${airport.name} ${airport.icao}`
    )}`,
    caption: candidates[0].caption,
  };
}

async function fetchMediaListForSlug(
  slug: string,
  airport: Airport,
  signal?: AbortSignal
): Promise<AirportPhotoResult | null> {
  const encoded = encodeURIComponent(slug.replace(/ /g, '_'));
  const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/media-list/${encoded}`, {
    signal,
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { items?: MediaListItem[] };
  const picked = pickBestMediaPhoto(data.items || [], airport);
  if (!picked) return null;
  return {
    ...picked,
    pageUrl: `https://en.wikipedia.org/wiki/${encoded}`,
  };
}

async function fetchSummaryPhotoForSlug(
  slug: string,
  signal?: AbortSignal
): Promise<AirportPhotoResult | null> {
  const encoded = encodeURIComponent(slug.replace(/ /g, '_'));
  const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encoded}`, {
    signal,
  });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    thumbnail?: { source?: string; width?: number; height?: number };
    originalimage?: { source?: string; width?: number; height?: number };
    content_urls?: { desktop?: { page?: string } };
  };
  const src = data.thumbnail?.source || data.originalimage?.source;
  const w = data.thumbnail?.width || data.originalimage?.width || 0;
  const h = data.thumbnail?.height || data.originalimage?.height || 0;
  if (!src) return null;
  // Reject SVGs, PNG logos, maps, satellite thumbnails, or extreme portrait/banner crops
  if (!/\.(jpe?g|webp)(\?|$)/i.test(src.split('?')[0].replace(/\.png$/i, ''))) {
    if (/\.svg/i.test(src) || /\.png/i.test(src)) return null;
  }
  if (/\.svg|\.png/i.test(src.split('?')[0])) return null;
  if (BAD_IMAGE_RE.test(src)) return null;
  if (w > 0 && h > 0 && (w / h < 1.05 || w / h > 2.6)) return null;

  return {
    url: src,
    pageUrl: data.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${encoded}`,
  };
}

async function searchWikiAirportSlug(airport: Airport, signal?: AbortSignal): Promise<string | null> {
  const query = `${airport.name} ${airport.icao} airport`;
  const url = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
    query
  )}&srlimit=3&format=json&origin=*`;
  const res = await fetch(url, { signal });
  if (!res.ok) return null;
  const data = (await res.json()) as { query?: { search?: { title?: string }[] } };
  const match = data.query?.search?.find((r) => /airport/i.test(r.title || ''));
  return match?.title || data.query?.search?.[0]?.title || null;
}

export async function fetchAirportPhoto(
  airport: Airport,
  signal?: AbortSignal
): Promise<AirportPhotoResult | null> {
  if (photoCache.has(airport.icao)) {
    return photoCache.get(airport.icao) ?? null;
  }

  let slug: string | null = AIRPORT_WIKI_TITLES[airport.icao] || null;

  if (!slug) {
    try {
      slug = await searchWikiAirportSlug(airport, signal);
    } catch {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    }
  }

  if (slug) {
    // 1. Try summary hero photo first (cleanest when it's a real landscape JPEG photo)
    try {
      const summary = await fetchSummaryPhotoForSlug(slug, signal);
      if (summary) {
        photoCache.set(airport.icao, summary);
        return summary;
      }
    } catch {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    }

    // 2. Fallback to article media-list picking the best real JPEG airport photo
    try {
      const media = await fetchMediaListForSlug(slug, airport, signal);
      if (media) {
        photoCache.set(airport.icao, media);
        return media;
      }
    } catch {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    }
  }

  // 3. Last resort: search Wikipedia title if hardcoded slug missed or had no usable photo
  if (AIRPORT_WIKI_TITLES[airport.icao]) {
    try {
      const searched = await searchWikiAirportSlug(airport, signal);
      if (searched && searched.replace(/ /g, '_') !== slug) {
        const media = await fetchMediaListForSlug(searched, airport, signal);
        if (media) {
          photoCache.set(airport.icao, media);
          return media;
        }
      }
    } catch {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    }
  }

  photoCache.set(airport.icao, null);
  return null;
}

function parseMetarSummary(raw: string): Pick<MetarResult, 'category' | 'wind' | 'tempDew' | 'qnh'> {
  const windMatch = raw.match(/\b(\d{3}|VRB)(\d{2,3})(G\d{2,3})?KT\b/);
  const wind = windMatch
    ? `${windMatch[1]}${windMatch[2]}${windMatch[3] || ''}KT`
    : undefined;

  const tempMatch = raw.match(/\b(M?\d{2})\/(M?\d{2})\b/);
  const tempDew = tempMatch
    ? `${tempMatch[1].replace('M', '-')}/${tempMatch[2].replace('M', '-')}°C`
    : undefined;

  const qnhMatch = raw.match(/\b(Q\d{4}|A\d{4})\b/);
  let qnh: string | undefined;
  if (qnhMatch) {
    const code = qnhMatch[1];
    qnh = code.startsWith('A')
      ? `${code.slice(1, 3)}.${code.slice(3)} inHg`
      : `${code.slice(1)} hPa`;
  }

  // Approximate flight category strictly from reported ceiling (BKN/OVC/VV) & visibility
  let visSm = 10;
  if (/\bCAVOK\b/.test(raw)) {
    visSm = 10;
  } else {
    const smMatch = raw.match(/\b(\d{1,2})\s*SM\b/);
    const mMatch = raw.match(/\b(\d{4})\b(?!Z|KT)/);
    if (smMatch) {
      visSm = parseInt(smMatch[1], 10);
    } else if (mMatch) {
      const meters = parseInt(mMatch[1], 10);
      if (meters <= 9999) visSm = meters / 1609.34;
    }
  }

  let ceilFt = 99999;
  const layerMatches = raw.matchAll(/\b(BKN|OVC|VV)(\d{3})\b/g);
  for (const m of layerMatches) {
    const ft = parseInt(m[2], 10) * 100;
    if (ft < ceilFt) ceilFt = ft;
  }

  let category: MetarResult['category'] = 'VFR';
  if (ceilFt < 500 || visSm < 1) category = 'LIFR';
  else if (ceilFt < 1000 || visSm < 3) category = 'IFR';
  else if (ceilFt <= 3000 || visSm <= 5) category = 'MVFR';

  return { category, wind, tempDew, qnh };
}

export async function fetchLiveMetar(
  icao: string,
  forceRefresh = false,
  signal?: AbortSignal
): Promise<MetarResult | null> {
  const code = icao.trim().toUpperCase();
  const cached = metarCache.get(code);
  if (!forceRefresh && cached && Date.now() - cached.fetchedAt < METAR_TTL_MS) {
    return cached;
  }

  const res = await fetch(`https://metar.vatsim.net/${encodeURIComponent(code)}`, {
    signal,
    cache: 'no-store',
  });
  if (!res.ok) return null;

  const text = (await res.text()).trim();
  // VATSIM returns plain text starting with ICAO; empty or error strings are ignored
  if (!text || text.length < 10 || !text.toUpperCase().includes(code)) {
    return null;
  }

  const firstLine = text.split(/\r?\n/)[0].trim();
  const result: MetarResult = {
    raw: firstLine,
    fetchedAt: Date.now(),
    ...parseMetarSummary(firstLine),
  };
  metarCache.set(code, result);
  return result;
}
