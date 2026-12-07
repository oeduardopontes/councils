import { requireUser } from "@/lib/auth";
import { AppNav } from "@/components/app-nav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <div className="min-h-screen">
      <AppNav user={user} />
      <main className="container-page py-10 md:py-14">{children}</main>
    </div>
  );
}
