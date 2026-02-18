// Vercel Serverless Function: /api/delete-user
// Exclui DEFINITIVAMENTE um cliente:
// - apaga manutenções ligadas aos contratos do cliente
// - apaga contratos
// - apaga profile
// - apaga usuário do Supabase Auth
//
// Variáveis Vercel:
// - SUPABASE_URL
// - SUPABASE_SERVICE_ROLE_KEY

const { createClient } = require("@supabase/supabase-js");

module.exports = async (req, res) => {
  try {
    if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

    const SUPABASE_URL = process.env.SUPABASE_URL;
    const SERVICE_ROLE = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!SUPABASE_URL || !SERVICE_ROLE) {
      return res.status(500).json({ error: "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY env vars." });
    }

    const { id } = req.body || {};
    if (!id) return res.status(400).json({ error: "Missing id." });

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE, {
      auth: { persistSession: false, autoRefreshToken: false }
    });

    // 1) Find contracts of this client
    const { data: contracts, error: cErr } = await admin
      .from("contracts")
      .select("id")
      .eq("client_id", id);

    if (cErr) return res.status(400).json({ error: cErr.message });

    const contractIds = (contracts || []).map(c => c.id);

    // 2) Delete maintenances tied to contracts
    if (contractIds.length) {
      const { error: mErr } = await admin
        .from("maintenances")
        .delete()
        .in("contract_id", contractIds);

      if (mErr) return res.status(400).json({ error: mErr.message });
    }

    // 3) Delete contracts
    const { error: delContractsErr } = await admin
      .from("contracts")
      .delete()
      .eq("client_id", id);

    if (delContractsErr) return res.status(400).json({ error: delContractsErr.message });

    // 4) Delete profile
    const { error: pErr } = await admin
      .from("profiles")
      .delete()
      .eq("id", id);

    if (pErr) return res.status(400).json({ error: pErr.message });

    // 5) Delete auth user
    const { error: aErr } = await admin.auth.admin.deleteUser(id);
    if (aErr) return res.status(400).json({ error: aErr.message });

    return res.status(200).json({ ok: true });
  } catch (e) {
    return res.status(500).json({ error: e?.message || "Unexpected error" });
  }
};
