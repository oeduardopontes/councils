import { requireUser } from "@/lib/auth";
import { getLlmPublicState } from "@/lib/llm";
import { SettingsForm } from "@/components/settings-form";

export const metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requireUser();
  const state = getLlmPublicState();

  return (
    <div className="mx-auto max-w-[820px]">
      <div className="border-b border-line pb-8">
        <p className="label">Settings</p>
        <h1 className="display mt-3 text-[48px] md:text-[56px]">The engine room.</h1>
        <p className="mt-3 max-w-[60ch] text-[15px] leading-relaxed text-muted">
          Councils is bring-your-own-model. The key stays on this machine, next to the database.
        </p>
      </div>

      <div className="mt-9">
        <SettingsForm state={state} />
      </div>

      <section className="mt-12 border-t border-line pt-6">
        <h2 className="text-[15px] font-medium">Account</h2>
        <dl className="mt-4 grid gap-3 text-[14px] sm:grid-cols-[140px_1fr]">
          <dt className="label">Name</dt>
          <dd>{user.name}</dd>
          <dt className="label">Email</dt>
          <dd>{user.email}</dd>
          <dt className="label">Database</dt>
          <dd className="font-mono text-[12px] text-ink-soft">data/councils.db</dd>
        </dl>
        <p className="mt-5 max-w-[70ch] text-[13px] leading-relaxed text-muted">
          This build is single-tenant in spirit: accounts are local, there is no password reset, and
          nothing leaves the machine except the prompts you send to your model provider.
        </p>
      </section>

      <section className="mt-12 border-t border-line pt-6">
        <h2 className="text-[15px] font-medium">Environment</h2>
        <p className="mt-2 max-w-[70ch] text-[13px] leading-relaxed text-muted">
          For deployment, set <code className="font-mono">DATABASE_PATH</code>,{" "}
          <code className="font-mono">APP_SECRET</code> (to encrypt the stored key), and{" "}
          <code className="font-mono">SEED_DEMO=false</code> on a public instance. Model keys can also
          come from <code className="font-mono">ANTHROPIC_API_KEY</code> or{" "}
          <code className="font-mono">OPENAI_API_KEY</code>.
        </p>
      </section>
    </div>
  );
}
