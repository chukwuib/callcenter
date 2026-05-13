---
name: Role Management
description: Real Supabase Auth with email/password + Google. Roles in user_roles table (admin/agent enum). New signups require admin approval (no role until granted). Super admin: chukwuib@gmail.com. Email confirmation TEMPORARILY DISABLED — re-enable around 2026-04-30.
type: feature
---
- Auth provider: Supabase Auth (email/password + Google via lovable.auth.signInWithOAuth)
- Email confirmation: **DISABLED (auto-confirm ON) as of 2026-04-23**. User asked to be reminded after 1 week (~2026-04-30) to re-enable it.
- Roles stored in `public.user_roles` (enum app_role: 'admin' | 'agent')
- `has_role(user_id, role)` security-definer function used in RLS
- `handle_new_user()` trigger auto-creates profile from auth.users
- New signups have NO role until an admin assigns one (ProtectedRoute shows "Access pending")
- Super admin: chukwuib@gmail.com (created via bootstrap-admin edge function)
- Demo creds (admin@pulsepoint.ng / agent@pulsepoint.ng) are no longer valid — removed
