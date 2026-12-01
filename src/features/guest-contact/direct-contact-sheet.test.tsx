// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { DirectContactSheet } from "./direct-contact-sheet";

afterEach(cleanup);

const all = { phone: "+27215550100", whatsapp: "+27215550101", email: "help@example.com" };

describe("DirectContactSheet", () => {
  it("should offer WhatsApp only, never a call or email link", () => {
    render(<DirectContactSheet contact={all} title="Tap repairs" name="Fixture plumber" />);

    expect(screen.queryByRole("button", { name: "Contact" })).not.toBeInTheDocument();
    const links = screen.getAllByRole("link");
    expect(links.map(link => link.textContent)).toEqual(["WhatsApp Fixture plumber"]);
    expect(links[0]!.getAttribute("href")).toMatch(/^https:\/\/wa\.me\/27215550101\?text=/);
    expect(document.querySelector('a[href^="tel:"], a[href^="mailto:"]')).toBeNull();
  });

  it("should say plainly when there is no way to message", () => {
    render(<DirectContactSheet contact={{ phone: all.phone, email: all.email }} title="Old listing" name="Venue" />);

    expect(screen.getByText("Contact details not provided")).toBeVisible();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("should block contact while availability is being checked", () => {
    render(<DirectContactSheet contact={all} title="Tap repairs" name="Fixture plumber" disabled />);

    expect(screen.getByRole("button", { name: "WhatsApp Fixture plumber" })).toBeDisabled();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
