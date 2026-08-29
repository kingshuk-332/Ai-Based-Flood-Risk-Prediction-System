# Contributing to AI Based Flood Risk Prediction System

Thanks for your interest in improving AI Based Flood Risk Prediction System. This document covers how to propose changes, coding conventions, and the PR process.

## Before You Start

For anything beyond a small fix, please open an issue first describing what you'd like to change and why, so the approach can be discussed before you invest time in an implementation.

## Development Setup

Follow [docs/SETUP.md](./docs/SETUP.md) to get the frontend, backend, and (optionally) ML pipeline running locally.

## Workflow

1. Fork the repository
2. Create a feature branch off `main`:
   ```bash
   git checkout -b feature/short-description
   ```
3. Make your changes, following the conventions below
4. Run the relevant checks before committing:
   ```bash
   npm run lint          # frontend
   pytest backend        # backend, if tests exist for the area you touched
   pytest ml/tests        # ML pipeline
   ```
5. Commit with a clear, descriptive message
6. Push your branch and open a pull request against `main`

## Coding Conventions

**Frontend (`src/`)**
- Functional React components with hooks; no class components
- Co-locate route-level components in `src/pages/`, reusable pieces in `src/components/`
- Keep API access behind `src/services/` — components should not call `axios`/`fetch` directly
- Follow the existing Tailwind utility-class style rather than introducing new CSS files
- Run `npm run lint` and resolve warnings before submitting

**Backend (`backend/`)**
- Route handlers stay thin; put business logic in dedicated modules (e.g. `risk.py`) rather than in routers
- Define request/response shapes as Pydantic schemas in `backend/schemas/`, not inline dicts
- Any new endpoint that returns data derived from real external sources should be explicit in its response about data freshness/provenance, consistent with the project's existing transparency notices

**ML (`ml/`)**
- Do not introduce new label sources without documenting their provenance and coverage limitations, per the standard set in `ml/README.md`
- New training scripts that produce demonstration-only artifacts must tag outputs clearly (see `experimental_baseline` naming) and must not be wired into the backend as a default model without that context being preserved in `docs/ARCHITECTURE.md`

## Pull Request Guidelines

- Keep PRs focused on a single change; large unrelated diffs are hard to review
- Describe what changed and why in the PR description, and link the related issue if one exists
- Update relevant documentation (`README.md`, `docs/`, or the affected package's own `README.md`) in the same PR as the code change
- Add or update tests for new backend/ML logic where practical

## Reporting Issues

When filing a bug report, please include:
- Steps to reproduce
- Expected vs. actual behavior
- Whether you were running frontend-only or the full stack, and your environment (OS, Node/Python versions)

## Code of Conduct

Be respectful and constructive. This project supports disaster-management use cases — treat accuracy and honesty about data/model limitations as a first-class requirement in any contribution, not an afterthought.
