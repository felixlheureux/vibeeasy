import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { App } from "../../src/client/App";

describe("temperature converter", () => {
  it("converts, swaps without rounding input, and resets using keyboard controls", async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(screen.getByLabelText("Converted temperature")).toHaveTextContent(
      "68 °F",
    );
    await user.clear(screen.getByLabelText("Temperature"));
    await user.type(screen.getByLabelText("Temperature"), "100");
    expect(screen.getByLabelText("Converted temperature")).toHaveTextContent(
      "212 °F",
    );
    await user.tab();
    expect(screen.getByLabelText("From")).toHaveFocus();
    await user.tab();
    await user.keyboard("{Enter}");
    expect(screen.getByLabelText("Temperature")).toHaveValue(212);
    expect(screen.getByLabelText("Converted temperature")).toHaveTextContent(
      "100 °C",
    );
    await user.click(screen.getByRole("button", { name: "Reset" }));
    expect(screen.getByLabelText("Temperature")).toHaveValue(20);
    expect(screen.getByLabelText("Converted temperature")).toHaveTextContent(
      "68 °F",
    );
  });
  it("hides invalid results, associates the error and disables swap until corrected", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.clear(screen.getByLabelText("Temperature"));
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a number");
    expect(screen.getByLabelText("Temperature")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getByLabelText("Temperature")).toHaveAccessibleDescription(
      /Enter a number/,
    );
    expect(screen.getByLabelText("Converted temperature")).toHaveTextContent(
      "—",
    );
    expect(screen.getByRole("button", { name: "Swap units" })).toBeDisabled();
    await user.type(screen.getByLabelText("Temperature"), "1000001");
    expect(screen.getByRole("alert")).toBeVisible();
    await user.clear(screen.getByLabelText("Temperature"));
    await user.type(screen.getByLabelText("Temperature"), "-40");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Converted temperature")).toHaveTextContent(
      "-40 °F",
    );
    await user.selectOptions(screen.getByLabelText("From"), "fahrenheit");
    expect(screen.getByLabelText("Converted temperature")).toHaveTextContent(
      "-40 °C",
    );
  });
});
