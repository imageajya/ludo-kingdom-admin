import { supabase } from "@/integrations/supabase/client";

async function requireAdminAccount(): Promise<void> {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("Admin account mein login karein.");
  const role = await supabase.rpc("has_role", { _user_id: data.user.id, _role: "admin" });
  const profile = await supabase.from("profiles").select("is_blocked").eq("id", data.user.id).maybeSingle();
  if (role.error || role.data !== true || profile.error || !profile.data || profile.data.is_blocked) {
    await supabase.auth.signOut();
    throw new Error("Is account ko admin access nahi hai.");
  }
}

export async function loginAdmin(email: string, password: string): Promise<void> {
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error || !data.session) throw new Error("Login nahi hua. Email/password aur Email sign-in settings check karein.");
  await requireAdminAccount();
}

export async function requestAdminPassword(email: string, redirectTo: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo });
  if (error) throw new Error("Password link nahi bhej paye. Email sign-in settings check karein ya baad mein try karein.");
}

export async function updateAdminPassword(password: string): Promise<void> {
  if (password.length < 12) throw new Error("Kam se kam 12 characters ka password rakhein.");
  await requireAdminAccount();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw new Error("Password save nahi hua. Naya password link mangayein aur dobara try karein.");
}