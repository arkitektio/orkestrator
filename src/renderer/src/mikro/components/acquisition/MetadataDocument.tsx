import { CopyButton } from "@/core/ui/copy-button";
import { Input } from "@/core/ui/input";
import { useMemo, useState } from "react";
import { flattenMetadata, searchMetadata } from "./metadataRows";

/** Rows shown before anyone asks for more: a document runs to hundreds. */
const PREVIEW_ROWS = 8;
/** Rows shown for a search or once opened: past this, narrowing is the way. */
const MAX_ROWS = 150;

/**
 * One metadata document kept as its source wrote it (the OME image metadata, a
 * DICOM or ABF header), as rows to scan and search. It opens on its first few
 * rows; a search runs over all of them. Renders nothing for an empty document.
 */
export const MetadataDocument = ({ title, metadata }: { title: string; metadata: unknown }) => {
  const rows = useMemo(() => flattenMetadata(metadata), [metadata]);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const found = useMemo(() => searchMetadata(rows, query), [rows, query]);
  if (rows.length === 0) return null;

  const searching = query.trim() !== "";
  const limit = searching || open ? MAX_ROWS : PREVIEW_ROWS;
  const shown = found.slice(0, limit);
  const hidden = found.length - shown.length;

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <div className="text-xs font-semibold">{title}</div>
        <span className="text-[0.625rem] tabular-nums text-muted-foreground">{rows.length} values</span>
        <CopyButton className="ml-auto" value={() => JSON.stringify(metadata, null, 2)} title="Copy as JSON" />
      </div>
      {rows.length > PREVIEW_ROWS && (
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={`Search ${title.toLowerCase()}…`}
          aria-label={`Search ${title.toLowerCase()}`}
        />
      )}
      {shown.length > 0 ? (
        <dl className="flex min-w-0 flex-col gap-1.5">
          {shown.map((row) => (
            <div key={row.path} className="min-w-0">
              <dt className="break-all font-mono text-[0.625rem] text-muted-foreground">{row.path}</dt>
              <dd className="break-words font-mono text-xs">{row.value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <div className="text-xs text-muted-foreground">Nothing matches.</div>
      )}
      {hidden > 0 &&
        (searching || open ? (
          <div className="text-xs text-muted-foreground">
            {hidden} more. Search to narrow them down.
          </div>
        ) : (
          <button
            type="button"
            className="w-fit text-xs text-muted-foreground underline decoration-dotted underline-offset-2 hover:text-foreground"
            onClick={() => setOpen(true)}
          >
            Show all {found.length}
          </button>
        ))}
    </div>
  );
};
