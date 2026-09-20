import { createFileRoute } from "@tanstack/react-router";
import { Placeholder } from "@/components/Placeholder";

export const Route = createFileRoute("/projects/$slug/nodes/$number")({
  component: () => {
    const { slug, number } = Route.useParams();
    return <Placeholder title="Node" subject={`${slug}#${number}`} />;
  },
});
