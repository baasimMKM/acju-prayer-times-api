# Production API Verification Report

**Date of Verification:** 2026-12-06
**Production URL:** `https://salahsl.vercel.app`
**Vercel Deployment ID:** `dpl_8zoLKxZMvQHDfdMBc6WRWHY34mnb`
**Supabase Project Ref:** `ipbopxnhotsljdfjrdxg` (`salahsl-api`, `ap-south-1`)

> **DEPLOYMENT STATUS:** Live in production on Vercel (`https://salahsl.vercel.app`) and connected to the `salahsl-api` Supabase database (`13` locations, `156` monthly sources, `4,745` valid prayer records, `13` preserved `2026-02-29` anomalies).
>
> All checks below were executed live over HTTPS against `https://salahsl.vercel.app`.

---

## 1. Network Smoke Tests (Live Production)
All HTTP responses, CORS headers, cache directives, and rate limits were verified via live HTTPS requests against `https://salahsl.vercel.app`.

| Endpoint | Method | Status Code | Validation Notes |
|----------|--------|-------------|------------------|
| `/` | `GET` | `200 OK` | Base API metadata resolves properly (`Cache-Control: public, max-age=86400`). |
| `/api/v1` | `GET` | `200 OK` | Base API router resolves properly (`version: 1.0.0`, `docs: /guide`). |
| `/api/v1/metadata` | `GET` | `200 OK` | Verifies `provider: ACJU`, `current_year: 2026`, `locations: 13`, `monthly_sources: 156`. |
| `/health` | `GET` | `404 Not Found` (Vercel) | Only `/` and `/api/(.*)` rewrite to `api/app.js` in `vercel.json` (works locally on Express; use `/api/v1/health` in production). |
| `/api/v1/health` | `GET` | `200 OK` | Verifies live Supabase DB connectivity (`locations: 13`, `monthly_sources: 156`, `valid_prayer_records: 4745`, `source_anomalies: 13`). |
| `/api/v1/locations` | `GET` | `200 OK` | Full array of 13 ACJU regions (`Cache-Control: public, max-age=86400`). |
| `/api/v1/locations/batticaloa-ampara` | `GET` | `200 OK` | Single-location metadata with ACJU source attribution (`RateLimit-Limit: 300`). |
| `/api/v1/locations/resolve?lat=7.2906&lng=81.6337` | `GET` | `200 OK` | GPS resolved to `batticaloa-ampara` (`Ampara` district / DS division). |
| `/api/v1/prayer-times/today?location=batticaloa-ampara` | `GET` | `200 OK` | Returns timetable for current Asia/Colombo date (`Cache-Control: public, max-age=300`). |
| `/api/v1/prayer-times/today?lat=7.2906&lng=81.6337` | `GET` | `200 OK` | Returns prayer timetable with GPS `resolution` metadata. |
| `/api/v1/prayer-times/today/all` | `GET` | `200 OK` | Returns all 13 regional timetables for today. |
| `/api/v1/prayer-times/batticaloa-ampara/2026-08-01` | `GET` | `200 OK` | Exact historical/fixed date resolution (`fajr: 04:34`, `sunrise: 05:56`). |
| `/api/v1/prayer-times/batticaloa-ampara/2026/08` | `GET` | `200 OK` | Returns full 31-day monthly schedule (`Cache-Control: public, max-age=604800`). |

## 2. Failure Handling & Boundaries
| Test Condition | Expected Status | Actual Status | Result |
|----------------|-----------------|---------------|--------|
| London Coordinates (`51.5074, -0.1278`) | `400 Bad Request` | `400` | Rejected: `LOCATION_OUTSIDE_SRI_LANKA`. |
| Ocean / Off-coast Coordinates (`5.8, 80.2`) | `404 Not Found` | `404` | Caught: `ACJU_LOCATION_UNRESOLVED`. |
| Missing Latitude/Longitude (`/resolve`) | `400 Bad Request` | `400` | Rejected: `MISSING_COORDINATES`. |
| Invalid Location Slug (`nonexistent-slug`) | `404 Not Found` | `404` | Caught: `LOCATION_NOT_FOUND`. |
| Unavailable Future Date (`2099-01-01`) | `404 Not Found` | `404` | Caught: `DATA_NOT_AVAILABLE`. |

## 3. Infrastructure & Middleware
| Middleware | Status | Verification Notes |
|------------|--------|--------------------|
| **CORS** | `PASS` | `Access-Control-Allow-Origin: *` verified across `/api/v1/*` and `/` responses. |
| **Cache Headers** | `PASS` | `/api/v1/health` & `/resolve` (`no-store`), `/today` (`public, max-age=300`), `/locations` & date queries (`public, max-age=86400`), monthly queries (`public, max-age=604800`). |
| **Rate Limiting** | `PASS` | `RateLimit-Limit` headers verified as `300` on `/health`, `/locations/:slug`, `/locations/resolve` and `30` on `/prayer-times/*`. |
| **Secrets & Keys** | `PASS` | `SUPABASE_URL` and `SUPABASE_ANON_KEY` stored as sensitive env vars on Vercel `salahsl`. `.env` excluded by `.gitignore`. |
