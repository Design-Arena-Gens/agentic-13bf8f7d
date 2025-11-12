## Funding Research Agent

Automated Next.js web application that orchestrates a lightweight data-gathering agent to discover Indian brands who are actively fundraising. The agent runs a search, visits each candidate website, and extracts contacts, addresses, historic funding statements, and business metrics.

### Features

- Guided brief builder to focus discovery on a specific funding theme.
- SerpAPI-powered search to locate recent results within India.
- HTML parsing pipeline (Cheerio + heuristics) that surfaces contacts, addresses, funding narratives, and business statistics.
- Interactive results dashboard with CSV export for offline diligence.
- Edge-aware implementation suitable for Vercel deployment.

### Getting Started

1. Install dependencies:

   ```bash
   npm install
   ```

2. Configure the required environment variable:

   ```bash
   cp .env.example .env.local
   ```

   Populate `SERPAPI_KEY` with a valid [SerpAPI](https://serpapi.com/) key that has Google Search enabled.

3. Run the development server:

   ```bash
   npm run dev
   ```

   Open http://localhost:3000 to access the dashboard.

### Production Build

```bash
npm run build
npm start
```

### Deployment

This project is optimized for Vercel. Ensure the `SERPAPI_KEY` environment variable is configured in your Vercel project before deploying.
