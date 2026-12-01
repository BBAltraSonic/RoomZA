import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  persona: vi.fn(),
  claims: vi.fn(),
  rpc: vi.fn(),
  from: vi.fn(),
  redirect: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ requireAnyPersona: mocks.persona }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { getClaims: mocks.claims } }) }));
vi.mock("@/lib/supabase/admin", () => ({ createUntypedClient: () => ({ rpc: mocks.rpc, from: mocks.from }) }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));

import { getOrganizationContext, getOrganizationManagementData } from "./data";

const userId = "11111111-1111-4111-8111-111111111111";
const sessionId = "22222222-2222-4222-8222-222222222222";

/** A query chain that resolves to the given rows, whichever filters are applied. */
function rows(data: unknown) {
  const chain: Record<string, unknown> = {};
  for (const method of ["select", "eq", "is", "order"]) chain[method] = vi.fn(() => chain);
  chain.maybeSingle = vi.fn(async () => ({ data, error: null }));
  chain.then = (resolve: (value: unknown) => unknown) => resolve({ data, error: null });
  return chain;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.persona.mockResolvedValue({ user: { id: userId }, profile: { id: userId } });
  mocks.claims.mockResolvedValue({ data: { claims: { sub: userId, session_id: sessionId } }, error: null });
  mocks.rpc.mockResolvedValue({ data: true, error: null });
  mocks.redirect.mockImplementation((path: string) => { throw new Error(`REDIRECT:${path}`); });
  mocks.from.mockImplementation((table: string) => rows(table === "profiles" ? { active_organization_id: null } : []));
});

describe("organization context for people without an organization", () => {
  it("returns an empty context instead of treating a personal lister as an organization member", async () => {
    const context = await getOrganizationContext();

    expect(context.memberships).toEqual([]);
    expect(context.activeOrganization).toBeNull();
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("sends a lister whose session lapsed back to their listings, not to the organization page", async () => {
    mocks.rpc.mockResolvedValue({ data: false, error: null });

    await expect(getOrganizationContext()).rejects.toThrow("REDIRECT:/auth?redirect=%2Fdashboard");
    expect(mocks.redirect).not.toHaveBeenCalledWith(expect.stringContaining("organization"));
  });

  it("returns to the organization page only when that page is what they opened", async () => {
    mocks.claims.mockResolvedValue({ data: { claims: { sub: "someone-else", session_id: sessionId } }, error: null });

    await expect(getOrganizationManagementData()).rejects.toThrow("REDIRECT:/auth?redirect=%2Fdashboard%2Forganization");
  });
});
