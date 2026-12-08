# ADR-0005: TinyFish Search + Fetch as the primary web source, behind adapters

- Status: accepted
- Date: 2026-12-01

## Context
Discovery needs web search (including `site:t.me` and known piracy sites) and page fetching for JavaScript-heavy piracy pages and Telegram previews. Options: Brave Search API (~$5 per 1,000 requests), Serper, SerpApi, self-hosted SearXNG + own headless browser, TinyFish.

## Decision
TinyFish Search and Fetch are the primary web search and page fetch sources. YouTube Data API and SerpApi Google Lens are additional adapters. Every source implements one `Source` interface and reports its own errors and quota state.

## Why
- Search and Fetch are free for developers as of late 2026 (reported ~30 searches/min, ~150 fetches/min, with hourly/daily caps).
- Fetch renders JS pages and returns media links, replacing most of a hand-written crawler.

## Consequences
- Vendor risk: TinyFish limits changed several times in 2026. Adapters isolate it; swapping to Brave/Serper is one adapter.
- Candidate media is still downloaded by Shield's own SSRF-safe downloader for fingerprinting.
- Check terms of use for this use case before hosted launch.
