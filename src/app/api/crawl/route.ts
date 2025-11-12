import { performance } from "node:perf_hooks";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { crawlSources, performSerpQuery } from "@/lib/crawler";
import { CrawlRequestPayload, CrawlResponse, ApiError } from "@/lib/types";

const requestSchema = z.object({
  query: z.string().min(3),
  maxResults: z.number().min(1).max(20).optional(),
  filters: z
    .object({
      requireInDomain: z.array(z.string()).optional(),
      excludeDomains: z.array(z.string()).optional(),
    })
    .optional(),
}) satisfies z.ZodType<CrawlRequestPayload>;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const started = performance.now();

  const raw = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(raw);
  if (!parsed.success) {
    const body: ApiError = {
      error: "Invalid request payload",
      details: parsed.error.flatten().formErrors.join("; "),
    };
    return NextResponse.json(body, { status: 400 });
  }

  try {
    const sources = await performSerpQuery(parsed.data);
    const results = await crawlSources(sources.slice(0, parsed.data.maxResults ?? 10));

    const response: CrawlResponse = {
      results,
      meta: {
        total: results.length,
        query: parsed.data.query,
        tookMs: Math.round(performance.now() - started),
      },
    };
    return NextResponse.json(response, { status: 200 });
  } catch (error) {
    console.error("Crawl failed", error);
    const message =
      error instanceof Error ? error.message : "Unexpected server error";
    const body: ApiError = {
      error: message,
    };
    return NextResponse.json(body, { status: 500 });
  }
}
