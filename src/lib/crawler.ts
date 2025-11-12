import { load } from "cheerio";
import { randomUUID } from "node:crypto";
import { CrawlRequestPayload, CrawlResult, DataSource } from "./types";

type JsonLdAddress = {
  streetAddress?: string;
  addressLocality?: string;
  addressRegion?: string;
  postalCode?: string;
  addressCountry?: string;
  [key: string]: unknown;
};

type JsonLdNode = {
  "@type"?: string | string[];
  name?: string;
  address?: string | JsonLdAddress | Array<JsonLdAddress | string>;
  [key: string]: unknown;
};

interface OrganicResult {
  title?: string;
  link?: string;
  snippet?: string;
  rich_snippet?: {
    top?: {
      detected_extensions?: Record<string, unknown>;
    };
  };
}

interface SerpApiResponse {
  organic_results?: OrganicResult[];
  error?: string;
}

const REQUEST_TIMEOUT_MS = 15000;

const serpApiKey = process.env.SERPAPI_KEY;

function withDefaultQuery(query: string): string {
  const normalized = query.trim();
  if (!normalized) {
    return "Indian consumer brands seeking funding and investment details";
  }
  return `${normalized} India funding contact details`;
}

export async function performSerpQuery(
  payload: CrawlRequestPayload,
): Promise<DataSource[]> {
  if (!serpApiKey) {
    throw new Error(
      "SERPAPI_KEY is not configured. Add it to the environment to enable discovery.",
    );
  }

  const url = new URL("https://serpapi.com/search.json");
  url.searchParams.set("engine", "google");
  url.searchParams.set("q", withDefaultQuery(payload.query));
  url.searchParams.set("google_domain", "google.co.in");
  url.searchParams.set("hl", "en");
  url.searchParams.set("gl", "in");
  url.searchParams.set("num", String(payload.maxResults ?? 10));
  url.searchParams.set("api_key", serpApiKey);

  const response = await fetch(url, { next: { revalidate: 0 } });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`SerpAPI request failed: ${response.status} ${text}`);
  }

  const data = (await response.json()) as SerpApiResponse;
  if (data.error) {
    throw new Error(`SerpAPI responded with error: ${data.error}`);
  }

  const sources: DataSource[] = [];
  const excludeDomains = payload.filters?.excludeDomains ?? [];
  const requireDomains = payload.filters?.requireInDomain ?? [];

  for (const item of data.organic_results ?? []) {
    if (!item.link) continue;
    const domain = extractDomain(item.link);
    if (excludeDomains.some((blocked) => domain.endsWith(blocked))) {
      continue;
    }
    if (
      requireDomains.length > 0 &&
      !requireDomains.some((allowed) => domain.includes(allowed))
    ) {
      continue;
    }
    sources.push({
      title: item.title,
      link: item.link,
      snippet: item.snippet,
    });
  }

  return sources;
}

export async function crawlSources(
  sources: DataSource[],
): Promise<CrawlResult[]> {
  const results: CrawlResult[] = [];
  for (const source of sources) {
    try {
      const crawled = await crawlSingleSource(source);
      results.push(crawled);
    } catch (error) {
      console.error(`Failed to crawl ${source.link}`, error);
    }
  }

  return dedupeByHost(results);
}

async function crawlSingleSource(source: DataSource): Promise<CrawlResult> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  const response = await fetch(source.link, {
    signal: controller.signal,
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36",
      Accept:
        "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.8",
    },
  }).finally(() => clearTimeout(timeoutId));

  if (!response.ok) {
    throw new Error(`Failed to fetch source (${response.status})`);
  }

  const html = await response.text();
  const $ = load(html);
  const pageText = $("body").text().replace(/\s+/g, " ").trim();
  const jsonLd = extractJsonLd($);

  const brandName =
    extractBrandName($, jsonLd) ??
    source.title ??
    extractDomain(source.link)?.replace(/^www\./, "") ??
    "Unknown brand";

  const contact = extractContactDetails($, pageText, jsonLd);
  const address = contact.addresses[0];
  const fundingHighlights = highlightSentences(pageText, [
    "funding",
    "raised",
    "investment",
    "investor",
    "seed",
    "series",
    "venture",
  ]);
  const businessStats = highlightSentences(pageText, [
    "revenue",
    "turnover",
    "customers",
    "market",
    "growth",
    "profit",
    "loss",
    "sales",
    "employees",
  ]);

  return {
    id: randomUUID(),
    brandName,
    website: source.link,
    headline: source.title,
    address,
    emails: Array.from(new Set(contact.emails)),
    phones: Array.from(new Set(contact.phones)),
    contactLinks: Array.from(new Set(contact.links)),
    fundingHighlights: fundingHighlights.slice(0, 5),
    businessStats: businessStats.slice(0, 5),
    source,
    scrapedAt: new Date().toISOString(),
  };
}

function extractDomain(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.hostname;
  } catch {
    return url;
  }
}

function extractJsonLd($: ReturnType<typeof load>): JsonLdNode[] {
  const blocks: JsonLdNode[] = [];
  $("script[type='application/ld+json']").each((_, el) => {
    try {
      const text = $(el).contents().text();
      if (!text) return;
      const parsed = JSON.parse(text) as JsonLdNode | JsonLdNode[];
      if (Array.isArray(parsed)) {
        blocks.push(...parsed);
      } else {
        blocks.push(parsed);
      }
    } catch {
      // ignore JSON parse errors
    }
  });
  return blocks;
}

function extractBrandName(
  $: ReturnType<typeof load>,
  jsonLd: JsonLdNode[],
): string | undefined {
  const ogSiteName = $('meta[property="og:site_name"]').attr("content");
  if (ogSiteName) return sanitize(ogSiteName);

  for (const block of jsonLd) {
    const type = block["@type"];
    const types = Array.isArray(type) ? type : [type];
    if (
      types.filter((value): value is string => typeof value === "string").some(
        (value) => ["Organization", "LocalBusiness", "Brand"].includes(value),
      ) &&
      typeof block.name === "string"
    ) {
      return sanitize(block.name);
    }
  }

  const title = $("title").text();
  if (title) return sanitize(title.split("|")[0]);

  return undefined;
}

function extractContactDetails(
  $: ReturnType<typeof load>,
  pageText: string,
  jsonLd: JsonLdNode[],
) {
  const emails = new Set<string>();
  const phones = new Set<string>();
  const links = new Set<string>();
  const addresses = new Set<string>();

  $("a[href^='mailto:']").each((_, el) => {
    const href = $(el).attr("href");
    if (!href) return;
    const email = href.replace(/^mailto:/i, "").trim();
    if (email) emails.add(email);
  });

  $("a[href^='tel:']").each((_, el) => {
    const href = $(el).attr("href");
    if (!href) return;
    const phone = href.replace(/^tel:/i, "").trim();
    if (phone) phones.add(normalizePhone(phone));
  });

  $("a[href*='linkedin.com/company']").each((_, el) => {
    const href = $(el).attr("href");
    if (href) links.add(href);
  });

  const emailMatches = pageText.match(
    /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-z]{2,}/g,
  );
  if (emailMatches) {
    emailMatches.forEach((email) => emails.add(email.toLowerCase()));
  }

  const phoneMatches = pageText.match(
    /\+?[0-9]{2,3}[ -]?[0-9]{3,5}[ -]?[0-9]{3,5}[ -]?[0-9]{0,4}/g,
  );
  if (phoneMatches) {
    phoneMatches.forEach((phone) => phones.add(normalizePhone(phone)));
  }

  for (const block of jsonLd) {
    const address = block.address;
    if (typeof address === "string") {
      addresses.add(sanitize(address));
    } else if (Array.isArray(address)) {
      address.forEach((entry) => {
        const formatted = formatStructuredAddress(entry);
        if (formatted) addresses.add(formatted);
      });
    } else if (typeof address === "object" && address) {
      const formatted = formatStructuredAddress(address as JsonLdAddress);
      if (formatted) addresses.add(formatted);
    }
  }

  const addressMatches = pageText.match(
    /(Address|Registered Office|Corporate Office)[:\s]+[^.]{20,120}/gi,
  );
  if (addressMatches) {
    addressMatches.forEach((segment) => {
      addresses.add(sanitize(segment.replace(/^(Address|Registered Office|Corporate Office)[:\s]+/i, "")));
    });
  }

  return {
    emails: Array.from(emails).slice(0, 5),
    phones: Array.from(phones).slice(0, 5),
    links: Array.from(links).slice(0, 5),
    addresses: Array.from(addresses).slice(0, 3),
  };
}

function formatStructuredAddress(
  address: JsonLdAddress | string,
): string | undefined {
  if (typeof address === "string") {
    return sanitize(address);
  }

  const parts: string[] = [];
  for (const key of [
    "streetAddress",
    "addressLocality",
    "addressRegion",
    "postalCode",
    "addressCountry",
  ]) {
    const value = address[key];
    if (typeof value === "string") {
      parts.push(value.trim());
    }
  }

  if (parts.length) {
    return parts.join(", ");
  }

  return undefined;
}

function sanitize(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function highlightSentences(text: string, keywords: string[]): string[] {
  const lowerKeywords = keywords.map((k) => k.toLowerCase());
  const sentences = text
    .split(/(?<=[.?!])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);

  const matches: string[] = [];
  for (const sentence of sentences) {
    const match = lowerKeywords.some((keyword) =>
      sentence.toLowerCase().includes(keyword),
    );
    if (match) {
      matches.push(sentence);
    }
    if (matches.length >= 8) break;
  }
  return matches;
}

function dedupeByHost(results: CrawlResult[]): CrawlResult[] {
  const seen = new Set<string>();
  const deduped: CrawlResult[] = [];
  for (const item of results) {
    const host = extractDomain(item.website);
    if (seen.has(host)) continue;
    seen.add(host);
    deduped.push(item);
  }
  return deduped;
}

function normalizePhone(raw: string): string {
  return raw.replace(/[^\d+]/g, "");
}
