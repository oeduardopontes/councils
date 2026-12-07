import Link from "next/link";
import { redirect } from "next/navigation";
import { demoLoginAction } from "@/app/actions";
import { getCurrentUser } from "@/lib/auth";
import { demoAvailable } from "@/lib/demo";
import { DEMO_CREDENTIALS } from "@/lib/seed";
import { LoginForm } from "@/components/auth-forms";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const user = await getCurrentUser();
  if (user) redirect("/dashboard");

  const params = await searchParams;
  const canDemo = demoAvailable();

  return (
    <div>
      <p className="label">Welcome back</p>
      <h1 className="display mt-4 text-[46px]">Take your seat.</h1>
      <p className="mt-4 text-[15px] leading-relaxed text-muted">
        Your personas, councils, and past sessions are where you left them.
      </p>

      {params.error === "demo-unavailable" ? (
        <p className="mt-6 border-l-2 border-dissent bg-dissent/5 px-3 py-2.5 text-[14px] text-dissent">
          The demo table is not seeded on this instance.
        </p>
      ) : null}

      <div className="mt-9">
        <LoginForm />
      </div>

      {canDemo ? (
        <>
          <div className="my-8 flex items-center gap-4">
            <span className="h-px flex-1 bg-line" />
            <span className="label">or</span>
            <span className="h-px flex-1 bg-line" />
          </div>
          <form action={demoLoginAction}>
            <button type="submit" className="btn btn-quiet w-full">
              Enter the demo table
            </button>
          </form>
          <p className="mt-3 text-center font-mono text-[12px] text-muted">
            {DEMO_CREDENTIALS.email} · {DEMO_CREDENTIALS.password}
          </p>
        </>
      ) : null}

      <p className="mt-9 text-[14px] text-muted">
        No table yet?{" "}
        <Link href="/signup" className="text-link">
          Open one
        </Link>
        .
      </p>
    </div>
  );
}
