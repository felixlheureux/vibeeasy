import { createMemoryHistory } from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

vi.mock("../../src/shared/auth-policy", () => ({
  PUBLIC_SIGNUP_ENABLED: false,
}));
const signUp = vi.hoisted(() => vi.fn());
vi.mock("../../src/client/features/auth/client", () => ({
  authClient: {
    useSession: () => ({
      data: null,
      isPending: false,
      isRefetching: false,
      error: null,
      refetch: vi.fn(),
    }),
    signUp: { email: signUp },
  },
}));

import App from "../../src/client/app/app";

it("closes the signup form under the source policy without a credential request", async () => {
  render(
    <App history={createMemoryHistory({ initialEntries: ["/signup"] })} />,
  );
  expect(
    await screen.findByRole("heading", { name: "Public signup is closed" }),
  ).toBeVisible();
  expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();
  expect(signUp).not.toHaveBeenCalled();
});
