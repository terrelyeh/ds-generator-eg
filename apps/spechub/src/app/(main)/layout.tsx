import { redirect } from "next/navigation";
import { createClient } from "@eg/db/server";
import { getCurrentUser } from "@eg/auth/session";
import { createAdminClient } from "@eg/db/admin";
import { can } from "@eg/auth/permissions";
import { MainShell } from "@/components/layout/main-shell";
import { loadOpenPlaceCount } from "@/lib/health/load";

export default async function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Proxy guarantees we have an auth.user, but the user might not have
  // a profile row (i.e. their Google email isn't in email_whitelist).
  // Catch that case here and redirect to /auth/no-access.
  const user = await getCurrentUser();

  if (!user) {
    // Belt-and-braces: ensure their session is killed so they don't loop.
    const supabase = await createClient();
    await supabase.auth.signOut();
    redirect("/auth/no-access");
  }

  // The navbar's 規格表健康檢查 badge: places in the sheets still to fix.
  const healthCount = can(user.role, "health.view") ? await loadOpenPlaceCount(createAdminClient()) : 0;

  return (
    <MainShell user={user} healthCount={healthCount}>
      {children}
    </MainShell>
  );
}
