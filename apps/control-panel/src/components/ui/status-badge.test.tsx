import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { StatusBadge, type StatusTone } from "./status-badge";

afterEach(cleanup);

it.each<StatusTone>(["success", "warning", "danger", "information", "neutral"])(
  "keeps a visible label and canonical token treatment for %s",
  (tone) => {
    render(<StatusBadge tone={tone} label="A meaningful status label" />);
    const badge = screen.getByText("A meaningful status label");
    expect(badge.getAttribute("data-slot")).toBe("status-badge");
    expect(badge.getAttribute("data-tone")).toBe(tone);
    expect(badge.classList.contains(`bg-status-${tone}`)).toBe(true);
    expect(badge.classList.contains(`text-status-${tone}-foreground`)).toBe(
      true,
    );
    expect(badge.classList.contains(`border-status-${tone}-border`)).toBe(true);
    expect(badge.getAttribute("role")).toBeNull();
    expect(badge.getAttribute("aria-hidden")).toBeNull();
    expect(badge.classList.contains("whitespace-nowrap")).toBe(false);
    expect(badge.classList.contains("whitespace-normal")).toBe(true);
  },
);
