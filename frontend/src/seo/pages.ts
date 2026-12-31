/**
 * 검색엔진 최적화(SEO) 설정 — 페이지별 메타태그·sitemap.xml의 단일 출처.
 *
 * - 화면: usePageMeta()가 주소가 바뀔 때마다 <head>를 이 값으로 바꿉니다(구글처럼 JS를 실행하는 검색엔진용).
 * - 빌드: vite.config.ts의 seoPlugin()이 공개 페이지마다 dist/<경로>/index.html을 미리 만들어
 *   메타태그를 HTML에 직접 넣습니다(네이버·카카오톡 미리보기처럼 JS를 실행하지 않는 크롤러용).
 *   같은 플러그인이 sitemap.xml도 이 목록으로 만듭니다.
 *
 * 이 파일은 브라우저와 Node(빌드) 양쪽에서 쓰므로 DOM·React를 import하지 않습니다.
 */

export const SITE_URL = 'https://apttaxs.com';
export const SITE_NAME = '아파트 세금 계산기';
export const OG_IMAGE = `${SITE_URL}/og-image.png`;

/** 모든 페이지 공통 키워드(‘세재’는 흔한 오타 검색어라 함께 넣습니다) */
const BASE_KEYWORDS = [
  '세제개편',
  '세제개편안',
  '2026 세제개편안',
  '세재개편',
  '세재개편안',
  '양도소득세',
  '보유세',
  '부동산세금계산',
  '부동산 세금 계산기',
  '아파트 세금 계산기',
];

export interface PageMeta {
  /** 경로(쿼리 없음). '/'는 홈 */
  path: string;
  /** 40자 이내(네이버 서치어드바이저 권고) */
  title: string;
  /** 80자 이내(네이버 서치어드바이저 권고). og:description에도 그대로 씀 */
  description: string;
  keywords: string[];
  /** 페이지 맨 위 큰 제목(h1) */
  heading: string;
  /** false면 noindex(없는 주소) */
  index: boolean;
  /** sitemap.xml에 넣을 공개 페이지만 지정 */
  sitemap?: { priority: number; changefreq: 'daily' | 'weekly' | 'monthly' };
  /** 구조화 데이터 종류(JSON-LD). 계산기 페이지만 */
  app?: { name: string; featureList: string[] };
}

/** 공개 페이지(검색 노출·sitemap 대상) */
export const PUBLIC_PAGES: PageMeta[] = [
  {
    path: '/',
    title: '아파트 세금 계산기 | 2026 세제개편안 양도세·보유세',
    heading: '아파트 세금 계산기',
    description:
      '2026 세제개편안 반영 아파트 세금 계산기. 양도세·보유세·취득세를 2026~2029년 연도별로 나란히 비교해 드립니다.',
    keywords: [...BASE_KEYWORDS, '취득세', '종합부동산세', '종부세', '재산세'],
    index: true,
    sitemap: { priority: 1.0, changefreq: 'weekly' },
    app: {
      name: '아파트 세금 계산기',
      featureList: ['양도소득세 계산(2026 세제개편안 반영)', '보유세(종합부동산세·재산세) 계산', '취득세 계산', '2026~2029년 연도별 비교'],
    },
  },
  {
    path: '/transfer',
    title: '양도세 계산기 2027 | 장특공제 개편 연도별 비교',
    heading: '양도세 계산기',
    description:
      '국회를 통과한 세제개편안을 반영한 양도소득세 계산기. 비거주 1주택·장특공제 개편을 2026~2029년으로 비교합니다.',
    keywords: [...BASE_KEYWORDS, '2027 양도세', '비거주 1주택 양도세', '장특공제 개편안', '양도세 계산기', '양도소득세 계산', '장기보유특별공제', '1세대1주택 비과세', '다주택 중과', '지방소득세'],
    index: true,
    sitemap: { priority: 0.9, changefreq: 'weekly' },
    app: {
      name: '양도소득세 계산기',
      featureList: ['2026 세제개편안 장기보유특별공제 반영', '1세대1주택 비과세·고가주택 과세', '다주택 중과 단계 반영', '2026~2029년 연도별 비교'],
    },
  },
  {
    path: '/holding',
    title: '보유세 계산기 2027 | 종부세 개편 연도별 비교',
    heading: '보유세 계산기',
    description:
      '2027년 종부세·재산세를 바로 계산하세요. 세제개편안을 반영해 2026~2029년 보유세를 비교합니다.',
    keywords: [...BASE_KEYWORDS, '보유세 계산기 2027', '2027년 종부세', '비거주 1주택 종부세', '종부세 개편안', '보유세 계산기', '종합부동산세', '종부세 계산기', '재산세 계산', '공정시장가액비율', '세부담상한'],
    index: true,
    sitemap: { priority: 0.9, changefreq: 'weekly' },
    app: {
      name: '보유세 계산기',
      featureList: ['종합부동산세 계산', '재산세 계산', '2026 세제개편안 반영', '2026~2029년 연도별 비교'],
    },
  },
  {
    path: '/acquisition',
    title: '취득세 계산기 | 아파트 다주택 중과·생애최초 감면',
    heading: '취득세 계산기',
    description:
      '아파트 취득세 계산기. 매수 가격과 주택 수로 취득세·지방교육세를 계산하고 다주택 중과·생애최초 감면을 반영합니다.',
    keywords: [...BASE_KEYWORDS, '취득세', '취득세 계산기', '아파트 취득세', '다주택 취득세 중과', '생애최초 감면'],
    index: true,
    sitemap: { priority: 0.8, changefreq: 'monthly' },
    app: {
      name: '취득세 계산기',
      featureList: ['취득세·지방교육세·농어촌특별세 계산', '다주택·조정대상지역 중과', '생애최초 감면'],
    },
  },
  {
    path: '/rules',
    title: '양도소득세 세율표·장기보유특별공제율 안내',
    heading: '양도세 세율 안내',
    description: '양도소득세 기본세율·중과세율, 장기보유특별공제율, 1세대1주택 비과세 기준을 2026~2029년 연도별로 정리했습니다.',
    keywords: [...BASE_KEYWORDS, '양도소득세 세율표', '양도세 누진공제', '장기보유특별공제율', '중과세율'],
    index: true,
    sitemap: { priority: 0.6, changefreq: 'monthly' },
  },
  {
    path: '/guide/non-resident-one-house',
    title: '비거주 1주택 종부세 2027 | 얼마나 오르고 누가 빠지나',
    heading: '비거주 1주택 종부세, 2027년부터 얼마나 내나',
    description: '살지 않는 1주택의 종부세를 공시가격별로 계산하고, 거주로 인정받는 경우와 신청 기간을 법 조문으로 정리했습니다.',
    keywords: ['비거주 1주택 종부세', '2027년 종부세', '1주택 종부세 기준', '종부세 14억', '종부세 거주 인정'],
    index: true,
    sitemap: { priority: 0.8, changefreq: 'monthly' },
  },
  {
    path: '/guide/when-to-sell-one-house',
    title: '장특공제 개편, 1주택 언제 파는 게 유리할까',
    heading: '장특공제 개편, 1주택은 언제 파는 게 유리할까',
    description: '1주택을 2026~2029년에 팔 때 양도세를 거주 기간별로 비교하고, 바뀐 공제율과 한도를 법 조문으로 정리했습니다.',
    keywords: ['장특공제 개편', '장기보유특별공제 2028', '장기거주 소득공제', '1주택 양도세', '양도세 언제 팔까'],
    index: true,
    sitemap: { priority: 0.8, changefreq: 'monthly' },
  },
  {
    path: '/guide/holding-tax-15eok',
    title: '공시가격 15억 아파트 보유세 | 2026~2029년 계산',
    heading: '공시가격 15억 아파트, 보유세 얼마나 내나',
    description: '공시가격 15억 원 1주택의 재산세와 종부세를 단계별로 계산하고, 거주 여부와 공동명의에 따른 차이를 정리했습니다.',
    keywords: ['공시가격 15억 보유세', '15억 아파트 재산세', '15억 종부세', '공동명의 종부세', '2027 보유세'],
    index: true,
    sitemap: { priority: 0.8, changefreq: 'monthly' },
  },
  {
    path: '/guide/temporary-two-houses',
    title: '일시적 2주택 비과세 | 처분기한 3년과 2년 구분',
    heading: '일시적 2주택, 언제까지 팔아야 하나',
    description: '이사하며 2주택이 됐을 때 예전 집을 언제까지 팔아야 세금이 없는지, 기한을 넘기면 얼마나 내는지 계산했습니다.',
    keywords: ['일시적 2주택', '일시적 2주택 비과세', '일시적 2주택 처분기한', '일시적 2주택 2년', '조정대상지역 2주택'],
    index: true,
    sitemap: { priority: 0.8, changefreq: 'monthly' },
  },
  {
    path: '/guide/one-house-over-12eok',
    title: '12억 초과 1주택 양도세 | 계산 방법과 가격별 세금',
    heading: '12억 넘는 1주택, 양도세 계산하는 법',
    description: '1주택을 12억 원 넘게 팔 때 양도세를 순서대로 계산하고, 파는 가격과 거주 기간별 세금을 표로 정리했습니다.',
    keywords: ['12억 초과 양도세', '고가주택 양도세', '1주택 양도세 계산', '1세대 1주택 비과세 12억', '양도세 계산 방법'],
    index: true,
    sitemap: { priority: 0.8, changefreq: 'monthly' },
  },
  {
    path: '/guide/multi-house-surcharge',
    title: '다주택자 양도세 중과 | 2026~2029년 세율과 계산',
    heading: '다주택자 양도세 중과, 얼마나 더 내나',
    description: '조정대상지역 다주택자의 양도세 중과를 2026~2029년 연도별로 계산하고, 중과에서 빠지는 집을 정리했습니다.',
    keywords: ['다주택자 양도세 중과', '양도세 중과 2027', '2주택 양도세', '3주택 양도세', '조정대상지역 중과세율'],
    index: true,
    sitemap: { priority: 0.8, changefreq: 'monthly' },
  },
  {
    path: '/guide/deductible-expenses',
    title: '양도세 필요경비 | 인정되는 것과 안 되는 것',
    heading: '양도세 필요경비, 되는 것과 안 되는 것',
    description: '취득세, 중개수수료, 수리비 중 양도세에서 빼 주는 비용을 구분하고, 세금이 얼마나 줄어드는지 계산했습니다.',
    keywords: ['양도세 필요경비', '양도세 인테리어 비용', '자본적 지출', '양도세 중개수수료', '양도세 샷시 비용'],
    index: true,
    sitemap: { priority: 0.8, changefreq: 'monthly' },
  },
  {
    path: '/guide/joint-ownership',
    title: '부부 공동명의 종부세 | 단독명의와 비교',
    heading: '부부 공동명의와 단독명의, 종부세 비교',
    description: '부부 공동명의와 단독명의의 종부세를 공시가격별로 비교하고, 9월에 신청하는 방법을 정리했습니다.',
    keywords: ['부부 공동명의 종부세', '공동명의 단독명의 비교', '공동명의 1주택 특례', '공동명의 종부세 신청', '공동명의 보유세'],
    index: true,
    sitemap: { priority: 0.8, changefreq: 'monthly' },
  },
  {
    path: '/about',
    title: '사이트 소개 | 아파트 세금 계산기',
    heading: '사이트 소개',
    description: '아파트 세금 계산기가 어떤 법을 기준으로 어떻게 계산하는지, 무엇은 반영하지 않는지 알려 드립니다.',
    keywords: [],
    index: true,
    sitemap: { priority: 0.3, changefreq: 'monthly' },
  },
  {
    path: '/privacy',
    title: '개인정보처리방침 | 아파트 세금 계산기',
    heading: '개인정보처리방침',
    description: '아파트 세금 계산기가 입력값, 쿠키, 광고 정보를 어떻게 다루는지 알려 드립니다.',
    keywords: [],
    index: true,
    sitemap: { priority: 0.2, changefreq: 'monthly' },
  },
];

/** 없는 주소(dist/404.html): 검색 제외, 광고 코드 없음 */
export const NOT_FOUND: PageMeta = {
  path: '',
  title: '페이지를 찾을 수 없습니다 - 아파트 세금 계산기',
  heading: '페이지를 찾을 수 없습니다',
  description: '요청한 페이지를 찾을 수 없습니다.',
  keywords: [],
  index: false,
};

/** 주소에 맞는 메타 정보 */
export function metaFor(pathname: string): PageMeta {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return PUBLIC_PAGES.find((p) => p.path === path) ?? NOT_FOUND;
}

/**
 * 대표 주소는 끝에 '/'를 붙입니다(https://apttaxs.com/transfer/).
 * 빌드 결과가 dist/transfer/index.html 폴더 구조라 nginx가 /transfer 를 /transfer/ 로 301 보내기 때문에,
 * canonical·sitemap·앱 안 링크를 모두 실제로 응답하는 주소에 맞춥니다.
 */
export const pageUrl = (path: string) => (path === '/' ? '/' : `${path}/`);
export const canonicalUrl = (meta: PageMeta) => `${SITE_URL}${pageUrl(meta.path)}`;

/** 구조화 데이터(JSON-LD). 계산기 페이지는 WebApplication, 홈은 WebSite도 함께 */
export function jsonLd(meta: PageMeta): object[] | null {
  if (!meta.app) return null;
  const app = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: meta.app.name,
    url: canonicalUrl(meta),
    description: meta.description,
    applicationCategory: 'FinanceApplication',
    operatingSystem: 'Web',
    inLanguage: 'ko-KR',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'KRW' },
    featureList: meta.app.featureList,
  };
  if (meta.path !== '/') return [app];
  const site = { '@context': 'https://schema.org', '@type': 'WebSite', name: SITE_NAME, alternateName: '아파트 세금계산기', url: `${SITE_URL}/`, inLanguage: 'ko-KR' };
  return [site, app];
}

/** 페이지마다 바뀌는 <head> 태그 목록(이름 → 값). 화면과 빌드가 똑같이 씁니다. */
export function headTags(meta: PageMeta) {
  const url = canonicalUrl(meta);
  return {
    name: {
      description: meta.description,
      keywords: meta.keywords.join(', '),
      robots: meta.index ? 'index, follow, max-image-preview:large' : 'noindex, nofollow',
      'twitter:title': meta.title,
      'twitter:description': meta.description,
    } as Record<string, string>,
    property: {
      'og:url': url,
      'og:title': meta.title,
      'og:description': meta.description,
    } as Record<string, string>,
    canonical: meta.index ? url : null,
  };
}

/** 구글 애드센스. 내용이 있는 공개 페이지에만 넣습니다(없는 주소 화면에 광고를 두면 정책 위반). */
const ADSENSE = '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-4399619998697703" crossorigin="anonymous"></script>';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** 빌드용: 메타 정보를 <head>에 넣을 HTML 문자열로 */
export function renderHead(meta: PageMeta): string {
  const t = headTags(meta);
  const lines = [`<title>${esc(meta.title)}</title>`];
  for (const [k, v] of Object.entries(t.name)) lines.push(`<meta name="${k}" content="${esc(v)}" />`);
  for (const [k, v] of Object.entries(t.property)) lines.push(`<meta property="${k}" content="${esc(v)}" />`);
  if (t.canonical) lines.push(`<link rel="canonical" href="${t.canonical}" />`);
  const ld = jsonLd(meta);
  if (ld) lines.push(`<script type="application/ld+json" id="ld-json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`);
  if (meta.index) lines.push(ADSENSE);
  return lines.join('\n    ');
}

/** 빌드용: sitemap.xml 본문 */
export function renderSitemap(lastmod: string): string {
  const urls = PUBLIC_PAGES.filter((p) => p.sitemap).map(
    (p) =>
      `  <url>\n    <loc>${canonicalUrl(p)}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>${p.sitemap!.changefreq}</changefreq>\n    <priority>${p.sitemap!.priority.toFixed(1)}</priority>\n  </url>`,
  );
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}
