# Project Memory

## Core
PulsePoint.ng: Genesys-style call center (ACD, Skills/Round-Robin/Priority routing).
Roles: Admin & Agent stored in user_roles table (NOT on profiles). Use has_role() in RLS.
Auth: Supabase Auth (email/password + Google). Email confirmation required. New signups need admin approval.
Super admin: chukwuib@gmail.com.
Design: Minimalist, white bg, vibrant palette (navy, blue, yellow, teal, pink).
Forbidden: Sequential image scroll animations.
DID (live, AT): +2342017001132 — used as Primary DID and Outbound Caller ID.

## Memories
- [Core Functionality](mem://project/core-functionality) — Genesys Cloud-style interaction routing, ACD for phone, email, and social media
- [Visual Identity](mem://style/visual-identity) — Minimalist clean white bg, vibrant palette, compact 45vh hero, glossy 3D bubbles
- [Role Management](mem://auth/role-management) — Supabase Auth + user_roles table, super admin chukwuib@gmail.com, signups need approval
- [Telephony Config](mem://config/telephony) — Initial telephony configuration DID for testing
- [Dashboards](mem://features/dashboards) — Admin Dashboard (analytics, routing) and Agent Dashboard (Live Console, queue)
