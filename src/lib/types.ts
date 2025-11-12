export interface CrawlRequestPayload {
  query: string;
  maxResults?: number;
  filters?: {
    requireInDomain?: string[];
    excludeDomains?: string[];
  };
}

export interface DataSource {
  title?: string;
  link: string;
  snippet?: string;
}

export interface CrawlResult {
  id: string;
  brandName: string;
  website: string;
  headline?: string;
  address?: string;
  emails: string[];
  phones: string[];
  contactLinks: string[];
  fundingHighlights: string[];
  businessStats: string[];
  source: DataSource;
  scrapedAt: string;
}

export interface CrawlResponse {
  results: CrawlResult[];
  meta: {
    total: number;
    query: string;
    tookMs: number;
  };
}

export interface ApiError {
  error: string;
  details?: string;
}
