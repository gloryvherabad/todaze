import type { Metadata } from "next";
import { ProjectsView } from "./ProjectsView";

export const metadata: Metadata = { title: "My Goals" };

export default function ProjectsPage() {
  return <ProjectsView />;
}
