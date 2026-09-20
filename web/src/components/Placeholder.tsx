import { Link } from "@tanstack/react-router";

// An address the console reserves but this prototype does not design.
export function Placeholder({ title, subject }: { title: string; subject?: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
      <h1 className="text-lg font-semibold">{title}</h1>
      {subject && <div className="mono text-sm text-accent">{subject}</div>}
      <p className="max-w-sm text-xs text-faint">Not designed in this prototype. The address exists so links from the run page land somewhere.</p>
      <Link to="/runs/$id" params={{ id: "01M2Z7RUN0PAGE00000000RND1" }} className="mt-2 text-xs text-muted underline hover:text-text">back to the run</Link>
    </div>
  );
}
