import { createFileRoute } from "@tanstack/react-router";
import { Placeholder } from "@/components/Placeholder";

export const Route = createFileRoute("/workers/$ref")({
  component: () => <Placeholder title="Worker" subject={Route.useParams().ref} />,
});
