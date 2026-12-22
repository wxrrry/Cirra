const BLOCKED_DOMAINS = [
  'doubleclick.net',
  'googlesyndication.com',
  'googleadservices.com',
  'googletagservices.com',
  'adservice.google.com',
  'pagead2.googlesyndication.com',
  'tpc.googlesyndication.com',
  'google-analytics.com',
  'googletagmanager.com',
  'adnxs.com',
  'taboola.com',
  'outbrain.com',
  'criteo.com',
  'criteo.net',
  'pubmatic.com',
  'rubiconproject.com',
  'openx.net',
  'casalemedia.com',
  'adsrvr.org',
  'advertising.com',
  'scorecardresearch.com',
  'quantserve.com',
  'hotjar.com',
  'clarity.ms',
  'mouseflow.com',
  'fullstory.com',
  'mixpanel.com',
  'amplitude.com',
  'segment.io',
  'segment.com',
  'branch.io',
  'appsflyer.com',
  'adjust.com',
  'moatads.com',
  'serving-sys.com',
  'mediamath.com',
  'turn.com',
  'mathtag.com',
  'amazon-adsystem.com',
  'ads-twitter.com',
  'analytics.twitter.com',
  'ads.linkedin.com',
  'snap.licdn.com',
  'connect.facebook.net',
  'pixel.facebook.com',
  'bat.bing.com',
  'ads.tiktok.com',
  'analytics.tiktok.com',
  'mc.yandex.ru',
  'an.yandex.ru',
  'bs.yandex.ru',
  'awaps.yandex.net',
  'adfox.ru',
  'banners.adfox.ru',
  'top-fwz1.mail.ru',
  'counter.yadro.ru',
  'tns-counter.ru',
  'counter.rambler.ru',
  'popads.net',
  'propellerads.com',
  'mgid.com',
  'revcontent.com',
  'zedo.com',
  'bidswitch.net',
  'sharethrough.com',
  'yieldmo.com',
  'teads.tv',
];

const BLOCKED_SET = new Set(BLOCKED_DOMAINS);

const NEVER_BLOCK = [
  'youtube.com',
  'youtu.be',
  'googlevideo.com',
  'ytimg.com',
  'ggpht.com',
  'youtube-nocookie.com',
];

function matchesList(host, listOrSet) {
  if (!host) return false;
  let cur = host.toLowerCase();
  while (cur) {
    if (listOrSet instanceof Set ? listOrSet.has(cur) : listOrSet.includes(cur)) return true;
    const dot = cur.indexOf('.');
    if (dot === -1) break;
    cur = cur.slice(dot + 1);
  }
  return false;
}

function getHost(raw) {
  try {
    return new URL(raw).hostname.toLowerCase();
  } catch {
    return '';
  }
}

function shouldBlock(details, enabled, allowMap) {
  if (!enabled) return false;
  if (!details || details.resourceType === 'mainFrame') return false;
  const targetHost = getHost(details.url);
  if (!targetHost) return false;
  if (matchesList(targetHost, NEVER_BLOCK)) return false;

  const pageUrl = details.referrer || details.webContents?.getURL?.() || '';
  const pageHost = getHost(pageUrl);
  if (pageHost && allowMap && allowMap[pageHost]) return false;

  return matchesList(targetHost, BLOCKED_SET);
}

const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'fbclid',
  'gclid',
  'yclid',
  'ymclid',
  'mc_cid',
  'mc_eid',
  'igshid',
  '_hsenc',
  '_hsmi',
  'ref_src',
  'spm',
  'si',
]);

function cleanUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (!/^https?:$/.test(u.protocol) || !u.search) return rawUrl;
    let changed = false;
    for (const key of [...u.searchParams.keys()]) {
      if (TRACKING_PARAMS.has(key.toLowerCase())) {
        u.searchParams.delete(key);
        changed = true;
      }
    }
    return changed ? u.href : rawUrl;
  } catch {
    return rawUrl;
  }
}

module.exports = { shouldBlock, getHost, cleanUrl, BLOCKED_DOMAINS, TRACKING_PARAMS };
