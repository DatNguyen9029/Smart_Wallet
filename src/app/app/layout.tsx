import { redirect } from "next/navigation";
import { AppShellNav } from "@/components/layout/AppShellNav";
import { getServerAuthContext } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const auth = await getServerAuthContext();

  if (!auth.configured) {
    return (
      <main className="mx-auto max-w-md px-4 py-10">
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-900">
          Chưa cấu hình biến môi trường Supabase trong <code>.env.local</code>.
        </div>
      </main>
    );
  }

  if (!auth.authenticated) {
    redirect("/login");
  }

  return <AppShellNav isAdmin={auth.isAdmin}>{children}</AppShellNav>;
}
