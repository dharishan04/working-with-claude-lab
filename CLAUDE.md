# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

The Marlowe & Finch operations dashboard: a Spring Boot JSON API (read-only, `GET` under `/api`) plus a vanilla JS single page served from `src/main/resources/static/`. It doubles as a Claude Code workshop repo — `workshop/` holds the labs and `docs/tickets/` the tickets (TODO-231, -232, -233). When working a ticket, the ticket file is the source of truth.

Dependencies in `pom.xml` are frozen. Changes require a CHG ticket.

