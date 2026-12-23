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
  const token = req.headers.get("Authorization")?.replace(/^Bearer\\s+/i, "").trim();
  if (!token) return respond({ error: "Sesi Super Admin tidak ditemukan." }, 401);

  const root = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: actorData, error: actorError } = await root.auth.getUser(token);
  const actor = actorData?.user;
  if (actorError || !actor) return respond({ error: "Sesi login tidak valid atau sudah kedaluwarsa." }, 401);
  if (actor.app_metadata?.role !== "super_admin") return respond({ error: "Hanya Super Admin yang boleh membuat akun admin." }, 403);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return respond({ error: "Data permintaan tidak valid." }, 400); }
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const displayName = typeof body.displayName === "string" ? body.displayName.trim() : "";
  if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) return respond({ error: "Alamat email tidak valid." }, 400);
  if (password.length < 8 || password.length > 72) return respond({ error: "Password harus terdiri dari 8–72 karakter." }, 400);
  if (!displayName || displayName.length > 80) return respond({ error: "Nama admin wajib diisi (maksimal 80 karakter)." }, 400);

  const { data, error } = await root.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { role: "admin" },
    user_metadata: { display_name: displayName, created_by_super_admin: actor.id },
  });
  if (error) {
    const message = error.message.toLowerCase().includes("already") || error.message.toLowerCase().includes("registered")
      ? "Email tersebut sudah terdaftar. Gunakan email lain."
      : "Akun admin gagal dibuat: " + error.message;
    return respond({ error: message }, 400);
  }

  return respond({
    success: true,
    user: { id: data.user.id, email: data.user.email, displayName, role: data.user.app_metadata?.role },
    message: "Akun admin berhasil dibuat.",
  });
});
