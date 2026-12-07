import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { SignupForm } from "@/components/auth-forms";

export const metadata = { title: "Open a table" };

export default async function SignupPage() {
  const user = await getCurrentUser();
  if (user) redirect("/dashboard");

  return (
    <div>
      <p className="label">New table</p>
      <h1 className="display mt-4 text-[46px]">Open a council.</h1>
      <p className="mt-4 text-[15px] leading-relaxed text-muted">
        Bring the people you actually think with — the operators, writers, and stubborn voices you
        keep coming back to.
      </p>
      <div className="mt-9">
        <SignupForm />
      </div>
      <p className="mt-8 text-[14px] text-muted">
        Already have a seat?{" "}
        <Link href="/login" className="text-link">
          Sign in
        </Link>
        .
      </p>
      <p className="mt-10 border-t border-line pt-5 text-[12px] leading-relaxed text-muted">
        Councils stores accounts locally in SQLite. Your model key stays on this machine unless you
        deploy it somewhere else.
      </p>
    </div>
  );
}
