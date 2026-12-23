import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function respond(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return respond({ error: "Method not allowed." }, 405);
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return respond({ error: "Konfigurasi server Supabase belum lengkap." }, 500);
  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "").trim();
  if (!token) return respond({ error: "Sesi Super Admin tidak ditemukan." }, 401);
  const root = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: actorData, error: actorError } = await root.auth.getUser(token);
  const actor = actorData?.user;
  if (actorError || !actor) return respond({ error: "Sesi login tidak valid atau sudah kedaluwarsa." }, 401);
  if (actor.app_metadata?.role !== "super_admin") return respond({ error: "Hanya Super Admin yang boleh mengelola Admin." }, 403);
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return respond({ error: "Data permintaan tidak valid." }, 400); }

  if (body.action === "revoke") {
    const userId = typeof body.userId === "string" ? body.userId : "";
    if (!userId) return respond({ error: "ID Admin tidak valid." }, 400);
    if (userId === actor.id) return respond({ error: "Hak akses akun yang sedang digunakan tidak dapat dicopot." }, 400);
    const { data: targetData, error: targetError } = await root.auth.admin.getUserById(userId);
    const target = targetData?.user;
    if (targetError || !target) return respond({ error: "Akun tidak ditemukan." }, 404);
    if (target.app_metadata?.role === "super_admin") return respond({ error: "Hak akses Super Admin tidak dapat dicopot melalui fitur ini." }, 403);
    if (target.app_metadata?.role !== "admin") return respond({ error: "Akun tersebut bukan Admin aktif." }, 400);
    const { error } = await root.auth.admin.updateUserById(userId, {
      app_metadata: { ...target.app_metadata, role: "member" },
    });
    if (error) return respond({ error: "Gagal mencopot hak akses Admin: " + error.message }, 400);
    return respond({ success: true, message: "Hak akses Admin berhasil dicopot. Akun tetap aktif sebagai anggota.", userId });
  }

  if (body.action !== "list") return respond({ error: "Aksi tidak dikenal." }, 400);
  const { data: userData, error: usersError } = await root.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (usersError) return respond({ error: "Daftar akun tidak dapat dimuat: " + usersError.message }, 400);
  const admins = (userData.users || []).filter(user => user.app_metadata?.role === "admin");
  const adminIds = admins.map(user => user.id);
  const [profilesResult, scriptsResult, mediaResult] = adminIds.length ? await Promise.all([
    root.from("profiles").select("id,display_name,avatar_url,created_at").in("id", adminIds),
    root.from("theatre_scripts").select("created_by").in("created_by", adminIds),
    root.from("theatre_media").select("created_by").in("created_by", adminIds),
  ]) : [{ data: [], error: null }, { data: [], error: null }, { data: [], error: null }];
  if (profilesResult.error || scriptsResult.error || mediaResult.error) {
    return respond({ error: "Analisis aktivitas Admin gagal dimuat." }, 500);
  }
  const profiles = new Map((profilesResult.data || []).map(profile => [profile.id, profile]));
  const scriptCounts = new Map<string, number>();
  const mediaCounts = new Map<string, number>();
  for (const row of scriptsResult.data || []) if (row.created_by) scriptCounts.set(row.created_by, (scriptCounts.get(row.created_by) || 0) + 1);
  for (const row of mediaResult.data || []) if (row.created_by) mediaCounts.set(row.created_by, (mediaCounts.get(row.created_by) || 0) + 1);
  const rows = admins.map(user => {
    const profile = profiles.get(user.id);
    return {
      id: user.id,
      email: user.email || "",
      displayName: profile?.display_name || user.user_metadata?.display_name || user.email || "Admin",
      avatarUrl: profile?.avatar_url || null,
      createdAt: user.created_at,
      lastSignInAt: user.last_sign_in_at || null,
      scripts: scriptCounts.get(user.id) || 0,
      media: mediaCounts.get(user.id) || 0,
    };
  }).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const recentCutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
  return respond({
    success: true,
    admins: rows,
    summary: {
      total: rows.length,
      recentlyActive: rows.filter(row => row.lastSignInAt && new Date(row.lastSignInAt).getTime() >= recentCutoff).length,
      neverSignedIn: rows.filter(row => !row.lastSignInAt).length,
      managedScripts: rows.reduce((sum, row) => sum + row.scripts, 0),
      managedMedia: rows.reduce((sum, row) => sum + row.media, 0),
    },
  });
});
