import { supabase } from "@/integrations/supabase/client";

async function requireAdminAccount(): Promise<void> {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("Admin login is required.");
  const role = await supabase.rpc("has_role", { _user_id: data.user.id, _role: "admin" });
  const profile = await supabase
    .from("profiles")
    .select("is_blocked")
    .eq("id", data.user.id)
    .maybeSingle();
  if (
    role.error ||
    role.data !== true ||
    profile.error ||
    !profile.data ||
    profile.data.is_blocked
  ) {
    await supabase.auth.signOut();
    throw new Error("This account does not have admin access.");
  }
}

export async function loginAdmin(email: string, password: string): Promise<void> {
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error || !data.session)
    throw new Error("Could not log in. Check your email, password and email sign-in settings.");
  await requireAdminAccount();
}

export async function requestAdminPassword(email: string, redirectTo: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo });
  if (error)
    throw new Error(
      "Could not send the password link. Check email sign-in settings or try again later.",
    );
}

export async function updateAdminPassword(password: string): Promise<void> {
  if (password.length < 12) throw new Error("Use a password with at least 12 characters.");
  await requireAdminAccount();
  const { error } = await supabase.auth.updateUser({ password });
  if (error)
    throw new Error("Could not save the password. Request a new password link and try again.");
}
