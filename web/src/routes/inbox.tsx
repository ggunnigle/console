import { createFileRoute } from "@tanstack/react-router";
import { Placeholder } from "@/components/Placeholder";

export const Route = createFileRoute("/inbox")({ component: () => <Placeholder title="Inbox" /> });
