import { createFileRoute } from "@tanstack/react-router";
import { Notes } from "@/features/notes/notes";

export const Route = createFileRoute("/")({ component: Notes });
