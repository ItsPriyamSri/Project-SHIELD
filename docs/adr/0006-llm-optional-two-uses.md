# ADR-0006: LLM is optional and used in two places only

- Status: accepted
- Date: 2026-12-01

## Context
v1 had seven AI features split between on-device and cloud Gemini, partly to satisfy hackathon judging. Several (route finding, notice drafting, visual verification) are better done deterministically.

## Decision
One cheap model behind `server/src/llm.ts`, used only for:
1. query expansion (transliterations, aliases, release tags), and
2. page context (credit, licensing, fair-use hints).
Output is zod-validated. With no API key, both features are skipped and the app still works. Matching never uses an LLM; routes come from a lookup table; notices come from a template.

## Why
- Matching must be measurable and repeatable (robustness suite), which an LLM verdict isn't.
- Legal text from a template is auditable; generated legal text is a liability.
- Fewer paid dependencies; easier to explain.

## Consequences
- Provider choice is a config detail (default: a small, cheap model with structured output).
- Candidate page text is untrusted; it is passed as data and the output is never executed or rendered as HTML.
