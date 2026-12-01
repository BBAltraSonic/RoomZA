// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ invite: vi.fn(), office: vi.fn() }));
vi.mock("./actions", () => ({ createOrganization: vi.fn(), createOrganizationOffice: mocks.office, inviteOrganizationMember: mocks.invite, revokeOrganizationMember: vi.fn() }));
import { OrganizationManagement } from "./organization-management";

const owner = { organizationName: "Team", role: "owner" as const };
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("organization management feedback", () => {
  it("keeps the invite and office buttons usable and explains what is missing", () => {
    render(<OrganizationManagement organization={owner} offices={[]} members={[]} invitations={[]} />);
    const invite = screen.getByRole("button", { name: "Create seven-day invitation" });
    const office = screen.getByRole("button", { name: "Add office" });
    expect(invite).not.toBeDisabled();
    expect(office).not.toBeDisabled();
    fireEvent.click(invite);
    expect(screen.getByRole("status")).toHaveTextContent("Enter the email address");
    fireEvent.change(screen.getByRole("textbox", { name: "Email address" }), { target: { value: "not-an-email" } });
    fireEvent.click(invite);
    expect(screen.getByRole("status")).toHaveTextContent("Enter a full email address");
    expect(screen.getByRole("textbox", { name: "Email address" })).toHaveAttribute("aria-invalid", "true");
    expect(mocks.invite).not.toHaveBeenCalled();
    fireEvent.click(office);
    expect(screen.getAllByRole("status").at(-1)).toHaveTextContent("Give the office a name");
    expect(mocks.office).not.toHaveBeenCalled();
  });

  it("shows the invitation link beside the button and copies it", async () => {
    mocks.invite.mockResolvedValue({ success: true, data: { inviteUrl: "https://roomza.test/organization/invite?token=abc" } });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    render(<OrganizationManagement organization={owner} offices={[]} members={[]} invitations={[]} />);
    fireEvent.change(screen.getByRole("textbox", { name: "Email address" }), { target: { value: " Agent@Example.com " } });
    fireEvent.click(screen.getByRole("button", { name: "Create seven-day invitation" }));
    expect(await screen.findByRole("textbox", { name: "Invitation link" })).toHaveValue("https://roomza.test/organization/invite?token=abc");
    expect(screen.getByRole("status")).toHaveTextContent("Invitation ready for Agent@Example.com");
    expect(mocks.invite).toHaveBeenCalledExactlyOnceWith({ email: "Agent@Example.com", role: "agent", officeId: null });
    fireEvent.click(screen.getByRole("button", { name: "Copy link" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("https://roomza.test/organization/invite?token=abc"));
    expect(screen.getByRole("button", { name: "Link copied" })).toBeInTheDocument();
  });

  it("shows a server refusal next to the invite button", async () => {
    mocks.invite.mockResolvedValue({ success: false, error: "A current invitation already exists for that email." });
    render(<OrganizationManagement organization={owner} offices={[]} members={[]} invitations={[]} />);
    fireEvent.change(screen.getByRole("textbox", { name: "Email address" }), { target: { value: "agent@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Create seven-day invitation" }));
    expect(await screen.findByRole("status")).toHaveTextContent("already exists");
    expect(screen.getByRole("textbox", { name: "Email address" })).toHaveValue("agent@example.com");
  });
});
