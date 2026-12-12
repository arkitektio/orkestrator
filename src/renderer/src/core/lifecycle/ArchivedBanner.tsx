import { StructureDisplay } from "@/core/smart/display/StructureDisplay";
import { Badge } from "@/core/ui/badge";
import Timestamp from "@/core/ui/timestamp";

/** Says a detail page's object is archived (retired): since when, by whom, why; read-only until undone. */
export const ArchivedBanner = ({
  label = "Archived",
  archive,
  children,
}: {
  label?: string;
  archive: { createdAt: string; reason?: string | null; user?: { sub: string } | null };
  /** What it means here, after the facts. */
  children?: React.ReactNode;
}) => (
  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
    <Badge variant="secondary">{label}</Badge>
    <Timestamp date={archive.createdAt} relative />
    {archive.user && <StructureDisplay identifier="@lok/user" id={archive.user.sub} variant="chip" />}
    {archive.reason && <span className="italic">“{archive.reason}”</span>}
    {children && <span>{children}</span>}
  </div>
);
