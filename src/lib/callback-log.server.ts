import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { readCallbackLog } from "./mxpay-config.server";

export async function adminCallbackLog(request: Request): Promise<Response> {
  const headers = { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "private, no-store" };
  const token = request.headers.get("Authorization")?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return new Response("Unauthorized", { status: 401, headers });
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) return new Response("Unavailable", { status: 503, headers });
  const client = createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) return new Response("Unauthorized", { status: 401, headers });
  const role = await client.rpc("has_role", { _user_id: data.user.id, _role: "admin" });
  if (role.error || role.data !== true) return new Response("Forbidden", { status: 403, headers });
  return new Response(await readCallbackLog(), { status: 200, headers });
}