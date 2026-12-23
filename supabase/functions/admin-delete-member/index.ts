import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function respond(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return respond({ error: "Method not allowed." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) return respond({ error: "Konfigurasi server Supabase belum lengkap." }, 500);

  const authorization = req.headers.get("Authorization");
  const token = authorization?.replace(/^Bearer\s+/i, "").trim();
  if (!token) return respond({ error: "Sesi login tidak ditemukan." }, 401);

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: authData, error: authError } = await admin.auth.getUser(token);
  const actor = authData?.user;
  if (authError || !actor) return respond({ error: "Sesi login tidak valid atau sudah kedaluwarsa." }, 401);
  if (actor.app_metadata?.role !== "super_admin") {
    return respond({ error: "Hanya Super Admin yang boleh menghapus anggota." }, 403);
  }

  let userId = "";
  try {
    const body = await req.json();
    userId = typeof body?.userId === "string" ? body.userId : "";
  } catch {
    return respond({ error: "Permintaan tidak valid." }, 400);
  }

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) {
    return respond({ error: "ID anggota tidak valid." }, 400);
  }
  if (userId === actor.id) return respond({ error: "Akun Super Admin yang sedang digunakan tidak dapat dihapus." }, 400);

  const { data: targetData, error: targetError } = await admin.auth.admin.getUserById(userId);
  if (targetError || !targetData?.user) return respond({ error: "Akun anggota tidak ditemukan." }, 404);
  const targetRole = targetData.user.app_metadata?.role;
  if (targetRole === "super_admin" || targetRole === "admin") {
    return respond({ error: "Fitur ini hanya dapat menghapus akun anggota biasa, bukan akun pengelola." }, 403);
  }

  const { error: deleteAuthError } = await admin.auth.admin.deleteUser(userId, false);
  if (deleteAuthError) return respond({ error: "Akun gagal dihapus: " + deleteAuthError.message }, 400);

  const cleanup = [
    admin.from("theatre_member_follows").delete().or("follower_id.eq." + userId + ",following_id.eq." + userId),
    admin.from("theatre_member_notifications").delete().eq("recipient_id", userId),
    admin.from("theatre_member_notifications").update({ actor_id: null }).eq("actor_id", userId),
    admin.from("theatre_script_likes").delete().eq("user_id", userId),
    admin.from("theatre_script_favorites").delete().eq("user_id", userId),
    admin.from("theatre_comment_likes").delete().eq("user_id", userId),
    admin.from("theatre_profile_views").delete().or("profile_id.eq." + userId + ",visitor_id.eq." + userId),
    admin.from("theatre_comments").update({ author_id: null }).eq("author_id", userId),
    admin.from("theatre_scripts").update({ created_by: null }).eq("created_by", userId),
    admin.from("theatre_media").update({ created_by: null }).eq("created_by", userId),
    admin.from("profiles").delete().eq("id", userId),
  ];
  const results = await Promise.all(cleanup);
  const failed = results.filter((result) => result.error);
  if (failed.length) {
    console.error("Member cleanup incomplete", failed.map((result) => result.error?.message));
    return respond({
      success: true,
      warning: "Akun autentikasi sudah dihapus, tetapi sebagian data relasi belum berhasil dibersihkan. Periksa log Edge Function.",
    }, 207);
  }

  return respond({ success: true, message: "Akun anggota dan relasi sosialnya berhasil dihapus." });
});
