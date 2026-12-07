import { getDb } from "./db";
import { DEMO_CREDENTIALS, demoLoginEnabled } from "./seed";

export function demoAvailable(): boolean {
  if (process.env.SEED_DEMO === "false") return false;
  if (!demoLoginEnabled()) return false;
  try {
    const row = getDb().prepare("SELECT id FROM users WHERE email = ?").get(DEMO_CREDENTIALS.email);
    return Boolean(row);
  } catch {
    return false;
  }
}
