import { HomeSection } from "@/core/layout/ModuleHome";
import { MikroProject } from "@/core/linkers";
import { cn } from "@/core/util/utils";
import { Briefcase } from "lucide-react";
import { BsPinFill } from "react-icons/bs";
import { Ordering, useGetProjectsQuery } from "../../api/graphql";

/**
 * The projects the user pinned, as shortcuts like the pinned folders: per user, so
 * nothing on the page narrows them. Nothing pinned draws nothing.
 */
export const PinnedProjects = ({ className }: { className?: string }) => {
  const { data } = useGetProjectsQuery({
    variables: { filters: { pinned: true }, ordering: [{ name: Ordering.Asc }], pagination: { limit: 30 } },
  });
  const projects = data?.projects ?? [];
  if (projects.length === 0) return null;

  return (
    <HomeSection
      className={className}
      title={
        <>
          <BsPinFill className="h-3 w-3" aria-hidden />
          Pinned projects
        </>
      }
    >
      <div className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-2">
        {projects.map((project) => (
          <MikroProject.Smart key={project.id} object={project} className="[container-type:normal]!">
            <MikroProject.DetailLink
              object={project}
              className={cn(
                "flex items-center gap-2.5 rounded-xl border border-border/50 bg-muted/20 p-2.5 transition-colors",
                "hover:border-primary/30 hover:bg-muted/50",
              )}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Briefcase className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium leading-tight text-foreground">{project.name}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {project.entityCount} {project.entityCount === 1 ? "entity" : "entities"}
                </span>
              </span>
            </MikroProject.DetailLink>
          </MikroProject.Smart>
        ))}
      </div>
    </HomeSection>
  );
};
