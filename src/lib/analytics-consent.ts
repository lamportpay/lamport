/**
 * Google Analytics loads only after the visitor accepts optional cookies (GoogleAnalytics.tsx
 * injects gtag.js then). Never put gtag.js or a gtag bootstrap in the served HTML (30 Oct 2026).
 */
export const ANALYTICS_ID = "G-J4DVLBPWRZ";
export const COOKIE_KEY = "lamportpay-cookie-consent";
export const COOKIE_VERSION = 2;
export const COOKIE_CHANGE_EVENT = "lamportpay:cookie-choice";
export type CookieChoice = "all" | "essential";

export function readCookieChoice(raw: string | null, now = Date.now()): CookieChoice | null {
  if (!raw) return null;
  try {
    const record = JSON.parse(raw) as { choice?: unknown; version?: unknown; at?: unknown };
    if (record.version !== COOKIE_VERSION || typeof record.at !== "string") return null;
    const age = now - Date.parse(record.at);
    if (!Number.isFinite(age) || age < 0 || age > 365 * 24 * 60 * 60 * 1000) return null;
    return record.choice === "all" || record.choice === "essential" ? record.choice : null;
  } catch { return null; }
}

const PUBLIC_PAGES = new Set(["/", "/about", "/people", "/how-it-works", "/workflow", "/whitepaper", "/docs", "/compliance", "/cookies", "/partners", "/technology", "/roadmap", "/contact", "/faq", "/blog", "/news"]);
export function analyticsPath(pathname: string): string | null {
  if (PUBLIC_PAGES.has(pathname)) return pathname;
  return /^\/(blog|news)\/[a-z0-9-]+$/.test(pathname) ? pathname : null;
}

/**
 * The referring site for the landing page view, as its origin only ("https://www.linkedin.com"):
 * never a path, query or anything that could identify a person. Empty for our own site, for no
 * referrer and for anything that isn't an http(s) address.
 */
export function analyticsReferrer(referrer: string, ownHostname: string): string {
  if (!referrer) return "";
  try {
    const url = new URL(referrer);
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    const host = url.hostname.toLowerCase();
    const own = ownHostname.toLowerCase().replace(/^www\./, "");
    if (host === own || host.endsWith(`.${own}`)) return "";
    return url.origin;
  } catch {
    return "";
  }
}

const CAMPAIGN_KEYS = ["utm_source", "utm_medium", "utm_campaign"] as const;
/**
 * Campaign tags from the landing address (utm_source, utm_medium, utm_campaign only), as a query
 * string ready to add to page_location. Any other parameter is dropped, and a value that isn't a
 * short plain label (letters, digits, "-", "_", "."; at most 64 characters) is dropped too.
 */
export function campaignQuery(search: string): string {
  let params: URLSearchParams;
  try { params = new URLSearchParams(search); } catch { return ""; }
  const kept = new URLSearchParams();
  for (const key of CAMPAIGN_KEYS) {
    const value = params.get(key);
    if (value && /^[A-Za-z0-9._-]{1,64}$/.test(value)) kept.set(key, value);
  }
  const query = kept.toString();
  return query ? `?${query}` : "";
}

/** The only events the site may send besides page views. They carry no parameters at all. */
export const ANALYTICS_EVENTS = ["early_access_signup"] as const;
export type AnalyticsEvent = (typeof ANALYTICS_EVENTS)[number];

/**
 * Sends one allowed event, with no parameters, only when the visitor has accepted analytics and
 * GoogleAnalytics.tsx has already loaded gtag. Does nothing otherwise and never throws.
 */
export function trackAnalyticsEvent(name: AnalyticsEvent): void {
  try {
    if (typeof window === "undefined") return;
    const win = window as Window & { gtag?: (...args: unknown[]) => void };
    if (!ANALYTICS_EVENTS.includes(name) || typeof win.gtag !== "function") return;
    if (readCookieChoice(window.localStorage.getItem(COOKIE_KEY)) !== "all") return;
    if (Reflect.get(win, `ga-disable-${ANALYTICS_ID}`) === true) return;
    win.gtag("event", name);
  } catch {
    /* analytics must never break the page */
  }
}
