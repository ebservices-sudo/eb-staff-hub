import { createFileRoute, redirect } from "@tanstack/react-router";

/**
 * New proposals are made in the Çmimorja (catalog prices, same design as the PDF).
 * The old free-form form dropped lines without a description, so prices showed 0.
 */
export const Route = createFileRoute("/_authenticated/proposals/new")({
  beforeLoad: () => {
    throw redirect({ to: "/cmimore" });
  },
});
