// @vitest-environment jsdom
import type { ReactNode } from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  viewings: vi.fn(),
  applicants: vi.fn(),
  listings: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ requireAnyPersona: vi.fn(async () => undefined) }));
vi.mock("@/features/viewings/actions/get-landlord-viewings", () => ({ getLandlordViewings: mocks.viewings }));
vi.mock("@/features/applications/actions", () => ({ getAllApplicants: mocks.applicants }));
vi.mock("@/features/listings/actions", () => ({ getMyListings: mocks.listings }));
vi.mock("@/features/viewings/components/viewing-scheduler", () => ({ ViewingScheduler: () => <div>Scheduler</div> }));
vi.mock("@/features/showings/viewing-hours-editor", () => ({
  ViewingHoursEditor: () => <fieldset aria-label="Viewing hours" />,
}));
vi.mock("next/link", () => ({ default: ({ href, children, ...props }: { href: string; children: ReactNode }) => <a href={href} {...props}>{children}</a> }));

import ViewingsPage from "./page";

const empty = { proposed: [], booked: [] };

beforeEach(() => {
  mocks.viewings.mockResolvedValue({ success: true, data: empty });
  mocks.applicants.mockResolvedValue({ success: true, data: {} });
  mocks.listings.mockResolvedValue({ success: true, data: [{ id: "listing-1" }] });
});
afterEach(cleanup);

describe("landlord viewings page", () => {
  it("lets a landlord with listings set the hours renters can book", async () => {
    render(await ViewingsPage());
    const section = screen.getByRole("region", { name: "When renters can book" });
    expect(within(section).getByRole("group", { name: "Viewing hours" })).toBeInTheDocument();
  });

  it("keeps the hours next to booked viewings too", async () => {
    mocks.viewings.mockResolvedValue({ success: true, data: { proposed: [], booked: [{ id: "v1" }] } });
    render(await ViewingsPage());
    expect(screen.getByText("Scheduler")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Viewing hours" })).toBeInTheDocument();
  });

  it("asks for a listing first instead of showing hours", async () => {
    mocks.listings.mockResolvedValue({ success: true, data: [] });
    render(await ViewingsPage());
    expect(screen.queryByRole("group", { name: "Viewing hours" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Create listing" })).toHaveAttribute("href", "/dashboard/listings/new");
  });
});
