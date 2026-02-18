// Vercel Serverless Function: /api/create-user
// Cria usuário no Supabase Auth + perfil em public.profiles
// Configure variáveis na Vercel (Project → Settings → Environment Variables):
// - SUPABASE_URL = https://SEU_PROJECT_ID.supabase.co
// - SUPABASE_SERVICE_ROLE_KEY = (service_role/secret)  ⚠️ NUNCA colocar no HTML

const { createClient } = require("@supabase/supabase-js");

module.exports = async (req, res) => {
  try {
    if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

    const SUPABASE_URL = process.env.SUPABASE_URL;
    const SERVICE_ROLE = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!SUPABASE_URL || !SERVICE_ROLE) {
      return res.status(500).json({ error: "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY env vars." });
    }

    const {
      role = "client",
      full_name,
      document,
      email,
      phone = null,
      address = null,
      status = "ativo",
      password
    } = req.body || {};

    if (!email || !password || !full_name || !document) {
      return res.status(400).json({ error: "Missing required fields." });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: "Password must be at least 6 characters." });
    }
    if (!["client", "admin"].includes(role)) {
      return res.status(400).json({ error: "Invalid role." });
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

    if (cErr) return res.status(400).json({ error: cErr.message });

    const userId = created?.user?.id;
    if (!userId) return res.status(500).json({ error: "User creation failed." });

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
      return res.status(400).json({ error: pErr.message });
    }

    return res.status(200).json({ ok: true, id: userId });
  } catch (e) {
    return res.status(500).json({ error: e?.message || "Unexpected error" });
  }
};
