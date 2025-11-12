'use client';

import { useMemo, useState } from "react";
import { CrawlRequestPayload, CrawlResult } from "@/lib/types";

const DEFAULT_QUERY =
  "Indian consumer brands seeking funding with contact information";

const defaultPayload: CrawlRequestPayload = {
  query: DEFAULT_QUERY,
  maxResults: 6,
  filters: {
    excludeDomains: ["linkedin.com", "facebook.com", "twitter.com"],
  },
};

export function AgentDashboard() {
  const [form, setForm] = useState<CrawlRequestPayload>(defaultPayload);
  const [results, setResults] = useState<CrawlResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [meta, setMeta] = useState<{ total: number; tookMs: number } | null>(
    null,
  );

  const disableSubmit = !form.query.trim() || isLoading;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/crawl", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      if (!response.ok) {
        const message = await response.json().catch(() => null);
        throw new Error(message?.error ?? "Failed to execute crawl");
      }

      const data = await response.json();
      setResults(data.results);
      setMeta(data.meta);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Unexpected error occurred";
      setError(message);
      setResults([]);
      setMeta(null);
    } finally {
      setIsLoading(false);
    }
  }

  const csvHref = useMemo(() => {
    if (!results.length) return null;
    const header = [
      "Brand Name",
      "Website",
      "Address",
      "Emails",
      "Phones",
      "Contacts",
      "Funding Highlights",
      "Business Stats",
      "Source Title",
      "Source Snippet",
    ];

    const lines = results.map((result) => [
      result.brandName,
      result.website,
      result.address ?? "",
      result.emails.join("; "),
      result.phones.join("; "),
      result.contactLinks.join("; "),
      result.fundingHighlights.join(" | "),
      result.businessStats.join(" | "),
      result.source.title ?? "",
      result.source.snippet ?? "",
    ]);

    const csvContent = [header, ...lines]
      .map((row) =>
        row
          .map((value) => {
            const cell = value.replace(/"/g, '""');
            if (cell.includes(",") || cell.includes("\n")) {
              return `"${cell}"`;
            }
            return cell;
          })
          .join(","),
      )
      .join("\n");

    return `data:text/csv;charset=utf-8,${encodeURIComponent(csvContent)}`;
  }, [results]);

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <header className="mb-6 space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Funding Research Agent
          </h1>
          <p className="text-sm text-slate-600">
            Discover Indian brands that are raising capital. Provide a search
            brief and the agent will discover websites, parse them for contact
            details, business metrics, and prior funding references.
          </p>
        </header>
        <form
          onSubmit={handleSubmit}
          className="grid gap-6 lg:grid-cols-[2fr,1fr]"
        >
          <div className="space-y-4">
            <label className="block space-y-2">
              <span className="text-sm font-medium text-slate-700">
                Discovery Brief
              </span>
              <textarea
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none transition hover:bg-white focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-200"
                rows={5}
                value={form.query}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, query: event.target.value }))
                }
                placeholder="e.g. D2C brands in India currently raising seed funding with published contact details"
              />
            </label>
          </div>
          <aside className="space-y-4 rounded-xl bg-slate-50 p-4">
            <div className="space-y-2">
              <label
                htmlFor="maxResults"
                className="flex items-center justify-between text-sm font-medium text-slate-700"
              >
                Max Results
                <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-700">
                  {form.maxResults ?? defaultPayload.maxResults}
                </span>
              </label>
              <input
                id="maxResults"
                type="range"
                min={3}
                max={12}
                value={form.maxResults ?? defaultPayload.maxResults ?? 6}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    maxResults: Number(event.target.value),
                  }))
                }
                className="w-full accent-blue-600"
              />
              <p className="text-xs text-slate-500">
                Controls the number of websites the agent will inspect for
                structured data.
              </p>
            </div>
            <div className="space-y-2">
              <span className="block text-sm font-medium text-slate-700">
                Domain Filters
              </span>
              <label className="flex items-center gap-2 text-xs text-slate-600">
                <input
                  type="checkbox"
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  checked={form.filters?.excludeDomains?.includes("linkedin.com")}
                  onChange={(event) => {
                    setForm((prev) => {
                      const base =
                        prev.filters?.excludeDomains ??
                        defaultPayload.filters?.excludeDomains ??
                        [];
                      const exclude = [...base];
                      if (event.target.checked) {
                        if (!exclude.includes("linkedin.com")) {
                          exclude.push("linkedin.com");
                        }
                      } else {
                        const index = exclude.indexOf("linkedin.com");
                        if (index >= 0) exclude.splice(index, 1);
                      }
                      return {
                        ...prev,
                        filters: {
                          ...prev.filters,
                          excludeDomains: [...new Set(exclude)],
                        },
                      };
                    });
                  }}
                />
                Exclude LinkedIn listings
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-600">
                <input
                  type="checkbox"
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  checked={form.filters?.excludeDomains?.includes("facebook.com")}
                  onChange={(event) => {
                    setForm((prev) => {
                      const base =
                        prev.filters?.excludeDomains ??
                        defaultPayload.filters?.excludeDomains ??
                        [];
                      const exclude = [...base];
                      if (event.target.checked) {
                        if (!exclude.includes("facebook.com")) {
                          exclude.push("facebook.com");
                        }
                      } else {
                        const index = exclude.indexOf("facebook.com");
                        if (index >= 0) exclude.splice(index, 1);
                      }
                      return {
                        ...prev,
                        filters: {
                          ...prev.filters,
                          excludeDomains: [...new Set(exclude)],
                        },
                      };
                    });
                  }}
                />
                Exclude Facebook pages
              </label>
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:cursor-not-allowed disabled:bg-slate-400"
              disabled={disableSubmit}
            >
              {isLoading ? "Scanning web..." : "Run funding scan"}
            </button>
            <p className="text-xs text-slate-500">
              Requires a valid SerpAPI key configured on the server. The agent
              respects robots.txt directives and fetches a small sample for due
              diligence.
            </p>
          </aside>
        </form>
        {error ? (
          <div className="mt-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        ) : null}
        {meta ? (
          <p className="mt-4 text-xs text-slate-500">
            Completed in {(meta.tookMs / 1000).toFixed(1)}s · {meta.total}{" "}
            records
          </p>
        ) : null}
      </section>

      <section className="space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Discovered Brands
            </h2>
            <p className="text-sm text-slate-600">
              Rich profiles including contact details, prior funding signals,
              and business metrics extracted directly from source websites.
            </p>
          </div>
          {csvHref ? (
            <a
              href={csvHref}
              download="funding-research.csv"
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-100"
            >
              Export CSV
            </a>
          ) : null}
        </header>

        {isLoading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600 shadow-sm">
            Gathering sources, crawling pages, and extracting structured data…
          </div>
        ) : null}

        {!isLoading && results.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-10 text-center text-sm text-slate-600">
            Launch a scan to populate the pipeline.
          </div>
        ) : null}

        <div className="grid gap-4">
          {results.map((result) => (
            <article
              key={result.id}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-blue-200 hover:shadow-md"
            >
              <header className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="text-xl font-semibold text-slate-900">
                    {result.brandName}
                  </h3>
                  <a
                    href={result.website}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm text-blue-600 hover:underline"
                  >
                    {result.website}
                  </a>
                </div>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
                  Scraped {new Date(result.scrapedAt).toLocaleString()}
                </span>
              </header>
              {result.address ? (
                <p className="mt-3 text-sm text-slate-600">
                  <span className="font-medium text-slate-700">Address:</span>{" "}
                  {result.address}
                </p>
              ) : null}
              <div className="mt-4 grid gap-4 md:grid-cols-3">
                <InfoList
                  title="Emails"
                  emptyLabel="No emails detected"
                  items={result.emails}
                />
                <InfoList
                  title="Phones"
                  emptyLabel="No phone numbers found"
                  items={result.phones}
                />
                <InfoList
                  title="Contact Links"
                  emptyLabel="No contact links detected"
                  items={result.contactLinks}
                  isLink
                />
              </div>
              <div className="mt-6 grid gap-4 md:grid-cols-2">
                <InfoList
                  title="Funding Highlights"
                  emptyLabel="No funding references detected"
                  items={result.fundingHighlights}
                />
                <InfoList
                  title="Business Metrics"
                  emptyLabel="No business metrics detected"
                  items={result.businessStats}
                />
              </div>
              <footer className="mt-6 rounded-xl bg-slate-50 p-4 text-xs text-slate-600">
                <p>
                  Source:{" "}
                  <a
                    href={result.source.link}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-blue-600 hover:underline"
                  >
                    {result.source.title ?? result.source.link}
                  </a>
                </p>
                {result.source.snippet ? (
                  <p className="mt-2 italic text-slate-500">
                    “{result.source.snippet}”
                  </p>
                ) : null}
              </footer>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

interface InfoListProps {
  title: string;
  items: string[];
  emptyLabel: string;
  isLink?: boolean;
}

function InfoList({ title, items, emptyLabel, isLink }: InfoListProps) {
  return (
    <div>
      <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
        {title}
      </h4>
      {items.length === 0 ? (
        <p className="mt-1 text-sm text-slate-400">{emptyLabel}</p>
      ) : (
        <ul className="mt-1 space-y-1 text-sm text-slate-700">
          {items.map((item) => (
            <li key={item}>
              {isLink ? (
                <a
                  href={item}
                  target="_blank"
                  rel="noreferrer"
                  className="text-blue-600 hover:underline"
                >
                  {item}
                </a>
              ) : (
                item
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
