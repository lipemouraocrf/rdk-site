// /.netlify/functions/create-user
// Cria um usuário no Supabase Auth + perfil em public.profiles (role client/admin)
//
// Variáveis de ambiente no Netlify (Site settings → Environment variables):
// - SUPABASE_URL = https://SEU_PROJECT_ID.supabase.co
// - SUPABASE_SERVICE_ROLE_KEY = (service_role / secret)  ⚠️ NUNCA colocar no HTML
//
// Endpoint: POST /.netlify/functions/create-user
// Body JSON:
// { role, full_name, document, email, phone, address, status, password }

import { createClient } from "@supabase/supabase-js";

export default async (request) => {
  try {
    if (request.method !== "POST") {
      return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405 });
    }

    const SUPABASE_URL = process.env.SUPABASE_URL;
    const SERVICE_ROLE = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!SUPABASE_URL || !SERVICE_ROLE) {
      return new Response(JSON.stringify({ error: "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY env vars." }), { status: 500 });
    }

    const body = await request.json();
    const {
      role = "client",
      full_name,
      document,
      email,
      phone = null,
      address = null,
      status = "ativo",
      password
    } = body || {};

    if (!email || !password || !full_name || !document) {
      return new Response(JSON.stringify({ error: "Missing required fields." }), { status: 400 });
    }
    if (password.length < 6) {
      return new Response(JSON.stringify({ error: "Password must be at least 6 characters." }), { status: 400 });
    }
    if (!["client", "admin"].includes(role)) {
      return new Response(JSON.stringify({ error: "Invalid role." }), { status: 400 });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE, {
      auth: { persistSession: false, autoRefreshToken: false }
    });

    // 1) Create Auth user
    const { data: created, error: cErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name, role }
    });

    if (cErr) {
      return new Response(JSON.stringify({ error: cErr.message }), { status: 400 });
    }

    const userId = created?.user?.id;
    if (!userId) {
      return new Response(JSON.stringify({ error: "User creation failed." }), { status: 500 });
    }

    // 2) Upsert profile row
    const { error: pErr } = await admin.from("profiles").upsert({
      id: userId,
      role,
      full_name,
      document,
      email,
      phone,
      address,
      status
    });

    if (pErr) {
      // best-effort rollback
      try { await admin.auth.admin.deleteUser(userId); } catch {}
      return new Response(JSON.stringify({ error: pErr.message }), { status: 400 });
    }

    return new Response(JSON.stringify({ ok: true, id: userId }), { status: 200 });
  } catch (e) {
    return new Response(JSON.stringify({ error: e?.message || "Unexpected error" }), { status: 500 });
  }
};
