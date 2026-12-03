import "dotenv/config";

/**
 * Deployment smoke test: checks the public catalogue, signs in as the demo
 * owner and verifies the protected dashboard endpoints. Run it against a local
 * or deployed API after seeding:
 *
 *   SMOKE_BASE_URL=https://api.example.com npm run smoke
 *
 * Credentials default to OWNER_EMAIL / OWNER_PASSWORD from the environment.
 */
const base = (
  process.env.SMOKE_BASE_URL ??
  process.env.BETTER_AUTH_URL ??
  "http://localhost:5000"
).replace(/\/$/, "");
/** BetterAuth rejects cross-origin writes without a trusted Origin header. */
const origin = process.env.SMOKE_ORIGIN ?? base;
const email = process.env.SMOKE_EMAIL ?? process.env.OWNER_EMAIL;
const password = process.env.SMOKE_PASSWORD ?? process.env.OWNER_PASSWORD;

if (!email || !password) {
  console.error("Set SMOKE_EMAIL and SMOKE_PASSWORD (or OWNER_EMAIL / OWNER_PASSWORD).");
  process.exit(1);
}

let cookie = "";
let failed = 0;

type Result = { status: number; body: unknown; raw: string };

async function call(path: string, body?: unknown): Promise<Result> {
  const response = await fetch(`${base}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      Origin: origin,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const setCookie = response.headers.getSetCookie?.() ?? [];
  if (setCookie.length > 0) {
    cookie = setCookie.map((value) => value.split(";")[0]).join("; ");
  }

  const raw = await response.text();
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(raw);
  } catch {
    // Non-JSON responses are reported through `raw`.
  }

  return { status: response.status, body: parsed, raw };
}

function check(name: string, ok: boolean, detail = "") {
  if (ok) {
    console.log(`  ok   ${name}`);
  } else {
    failed += 1;
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

async function main() {
  console.log(`[smoke] ${base}`);

  const health = await call("/api/health");
  check(
    "GET /api/health",
    health.status === 200 && (health.body as { ok?: boolean })?.ok === true,
    `status ${health.status}`,
  );

  const catalogue = await call("/api/equipment?limit=1");
  const items = (catalogue.body as { items?: unknown[] })?.items;
  check(
    "GET /api/equipment",
    catalogue.status === 200 && Array.isArray(items),
    `status ${catalogue.status}`,
  );
  check(
    "catalogue is not empty (run seed:demo)",
    Array.isArray(items) && items.length > 0,
    "no approved listings",
  );

  const signIn = await call("/api/auth/sign-in/email", { email, password });
  check("POST /api/auth/sign-in/email", signIn.status === 200, `status ${signIn.status}`);

  const token = await call("/api/session/token", {});
  const role = (token.body as { user?: { role?: string } })?.user?.role;
  check(
    "POST /api/session/token",
    token.status === 200 && typeof role === "string",
    `status ${token.status}`,
  );

  const me = await call("/api/session/me");
  check("GET /api/session/me", me.status === 200, `status ${me.status}`);

  if (role === "owner" || role === "admin") {
    const analytics = await call(role === "admin" ? "/api/analytics/admin" : "/api/analytics/owner");
    check(`GET /api/analytics/${role}`, analytics.status === 200, `status ${analytics.status}`);
  }

  if (role === "owner") {
    const mine = await call("/api/equipment/mine");
    check("GET /api/equipment/mine", mine.status === 200, `status ${mine.status}`);
  }

  if (failed > 0) {
    console.error(`[smoke] ${failed} check(s) failed`);
    process.exit(1);
  }

  console.log("[smoke] all checks passed");
}

main().catch((error) => {
  console.error("[smoke] request failed", error);
  process.exit(1);
});
