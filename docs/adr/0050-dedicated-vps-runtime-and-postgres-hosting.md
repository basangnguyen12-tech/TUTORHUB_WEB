# ADR 0050: Dedicated Always-On Linux VPS Hosting for Core API, Outbox Worker, Whiteboard Runtime, and PostgreSQL 18

- Status: Accepted
- Date: 2026-12-05
- Scope: Staging / Private Alpha & Early Pilot runtime hosting (`tutorhub-core-api`, `tutorhub-worker`, `tutorhub-whiteboard-runtime`, PostgreSQL 18, automated B2 backups)
- Extends: ADR-0003 (Go modular monolith), ADR-0011 (Cloudflare Pages + API origin), ADR-0018 (durable outbox worker), ADR-0026 (Backblaze B2 object storage), ADR-0049 (Lavie AI Studio)
- Updates: `docs/DEPLOYMENT_BASELINE.md` ("Quyết định vận hành hiện tại")

## Context

1. Render Free Web Services spin down after inactivity, causing 35–50 second cold-start delays on initial HTTP/SSE requests and whiteboard room joins, and could not host the non-spin-down `tutorhub-worker` outbox process (`ADR-0018`).
2. Running always-on 24/7 health checks and `tutorhub-worker` polling (`720 hours/month`) against Neon's Free tier (`100 CU-hours/month`) exhausts monthly compute hours mid-month, while cross-region calls between Hong Kong (`East Asia`) and Singapore add ~35–45 ms per SQL round-trip.
3. The project owner provisioned a dedicated Ubuntu 24.04 LTS x64 virtual machine (`2 vCPUs`, `4 GiB RAM`, `Standard SSD`, `East Asia`) under `Azure for Students` (`20.205.110.97`) with DNS records `api-origin.tutorhub.vn` and `collab.tutorhub.vn`.

## Decision

1. **Keep Static Web & Edge Proxy on Cloudflare Pages (`tutorhub.vn`)**:
   - `tutorhub-web` and `functions/api/[[path]].ts` remain on Cloudflare Pages (`EDGE_CONTEXT_SECRET` HMAC-SHA256 verification unchanged), forwarding `/api/*` to `CORE_API_ORIGIN=https://api-origin.tutorhub.vn`.
   - Object storage (`Backblaze B2`), WebRTC media (`LiveKit Cloud`), transactional email (`Resend`), and AI (`OpenAI Responses API`) remain external managed services.

2. **Consolidate Stateful & Always-On Compute onto Dedicated Docker Compose Stack (`/opt/tutorhub`)**:
   - **Caddy 2** terminates public TLS 1.2/1.3 (`Let's Encrypt` automatic ACME) on ports `80/443` ONLY for `api-origin.tutorhub.vn` (`-> core-api:8080`, `flush_interval -1` for zero-buffer Lavie SSE streaming) and `collab.tutorhub.vn` (`-> whiteboard-runtime:3000` WebSockets).
   - **PostgreSQL 18 (`postgres:18-alpine`)** runs on an isolated internal Docker bridge network (`tutorhub_internal`, `0` host port exposure) with internal CA-verified TLS (`ssl=on`), tuned for `4 GiB RAM` (`shared_buffers=512MB`, `effective_cache_size=1536MB`), preserving 100% row-for-row and ACL parity with Neon (`neondb_owner`, `tutorhub_runtime`, `tutorhub_worker`, `tutorhub_collab_worker`, `tutorhub_auth_maintenance`, `tutorhub_poll_maintenance`, `tutorhub_lavie_maintenance`).
   - **Durable Outbox Worker & Retention Jobs**: `tutorhub-worker` runs continuously (`restart: unless-stopped`) alongside hourly systemd/cron invocations of `tutorhub-auth-maintenance` and `tutorhub-auth-maintenance lavie`.
   - **Host Hardening & Off-Host Backups**: `ufw` allows only `22/tcp`, `80/tcp`, and `443/tcp`; SSH key-only authentication; `2 GiB` swap file; daily compressed `pg_dump -Fc` backups uploaded with retention prefix `db-backups/` to the private Backblaze B2 bucket.

## Consequences

- Zero cold-start latency (`24/7` availability) for API, Lavie SSE, Outbox notifications, and Whiteboard collaboration, with sub-millisecond (`~0.1 ms`) local SQL queries and zero Neon compute-hour ceiling.
- Render services remain available as a cold standby rollback target during cutover verification.
- Single-VM availability requires automated daily off-host Backblaze B2 backups and periodic restore drills before scaling to multi-node production.
