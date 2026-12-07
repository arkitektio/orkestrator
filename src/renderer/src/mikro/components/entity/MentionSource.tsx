import {
  MikroAnnotation,
  MikroArrayDataset,
  MikroScalarDataset,
  MikroSparseDataset,
  MikroTableDataset,
} from "@/core/linkers";
import type { MentionAnchorFragment } from "../../api/graphql";
import { coordinatesLabel } from "./entityFacts";

type Source = {
  anchor?: MentionAnchorFragment | null;
  segmentation?: MentionAnchorFragment | null;
  label?: number | null;
  annotation?: { id: string; name?: string | null; collection: { name?: string | null } } | null;
  scalar?: { id: string; name: string } | null;
};

const AnchorLink = ({ anchor }: { anchor: MentionAnchorFragment }) => {
  const where = coordinatesLabel(anchor.coordinates);
  const suffix = where ? <span className="text-muted-foreground"> ({where})</span> : null;
  if (anchor.dataset)
    return <MikroArrayDataset.DetailLink object={anchor.dataset}>{anchor.dataset.name}{suffix}</MikroArrayDataset.DetailLink>;
  if (anchor.table)
    return <MikroTableDataset.DetailLink object={anchor.table}>{anchor.table.name}{suffix}</MikroTableDataset.DetailLink>;
  if (anchor.sparse)
    return <MikroSparseDataset.DetailLink object={anchor.sparse}>{anchor.sparse.name}{suffix}</MikroSparseDataset.DetailLink>;
  return <span>anchor {anchor.id}</span>;
};

/** Where a mention speaks from, as a link: a dataset (or a channel of it), a shape, a mask label, a scalar. */
export const MentionSource = ({ source }: { source: Source }) => {
  if (source.annotation)
    return (
      <MikroAnnotation.DetailLink object={source.annotation}>
        {source.annotation.name || `shape ${source.annotation.id}`}
        {source.annotation.collection.name && <span className="text-muted-foreground"> in {source.annotation.collection.name}</span>}
      </MikroAnnotation.DetailLink>
    );
  if (source.segmentation)
    return (
      <span>
        label {source.label} of <AnchorLink anchor={source.segmentation} />
      </span>
    );
  if (source.scalar) return <MikroScalarDataset.DetailLink object={source.scalar}>{source.scalar.name}</MikroScalarDataset.DetailLink>;
  if (source.anchor) return <AnchorLink anchor={source.anchor} />;
  return <span className="text-muted-foreground">nothing</span>;
};
