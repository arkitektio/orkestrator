import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { HOME_PAGE_SIZE } from "./paging";
import type { ApolloError } from "@apollo/client";
import { FileIcon, Grid3x3 } from "lucide-react";
import { Link } from "react-router-dom";
import { HomeSection } from "@/core/layout/ModuleHome";
import { MikroArrayDataset, MikroFile } from "@/core/linkers";
import { BentoGrid, BentoItem, type BentoSpan } from "@/core/ui/bento-grid";
import { Button } from "@/core/ui/button";
import { ErrorNote } from "@/core/ui/error-note";
import { Name } from "@/core/ui/name";
import { cn } from "@/core/util/utils";
import { CARD_TONES, CardFrame, type CardTone } from "@/core/ui/card-frame";
import {
  HomeRootDetailsDocument,
  HomeRootDetailsQuery,
  HomeRootsDocument,
  HomeRootsQuery,
  LineageNodeKind,
  ListArrayDatasetFragment,
  MeasuredRootFilter,
  useHomeRootDetailsQuery,
  useHomeRootsQuery,
} from "../../api/graphql";
import SeriesMiniCard from "../cards/SeriesMiniCard";
import { KIND_LABEL, lineageLink } from "../lineage/lineageGraph";
import { KIND_ICON, SMART_BY_KIND } from "../lineage/LineageNodes";
import { describeShape } from "../sparse/sparseFacts";
import { formatAxes, formatBytes, spatialSpecOf, splitAxesBySpec } from "../../specs";
import { rootKey } from "./fileResults";
import { useHomeResult, useHomeResultMap } from "./homeResults";
import { hasMorePages, loadedPages } from "./pages";
import { useMikro } from "../../api/funcs";
import { ResultCount } from "./ResultChips";

type Root = HomeRootsQuery["roots"][number];
type HomeFile = NonNullable<HomeRootDetailsQuery["files"]>[number];
type Series = { id: string; dataset: ListArrayDatasetFragment; series?: string | null };

const PAGE = HOME_PAGE_SIZE;
/** Images a card shows before it says "+N more". */
const MAX_SHOWN = 5;
/** The narrowest a grid column may get, and the grid's gap, in px. */
const COLUMN = 220;
const GAP = 12;
const PHI = 1.618;

/** How many `COLUMN`-wide columns fit across the element, as it resizes. */
const useColumnCount = () => {
  const ref = useRef<HTMLDivElement>(null);
  const [count, setCount] = useState(4);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      setCount(Math.max(1, Math.floor((entry.contentRect.width + GAP) / (COLUMN + GAP))));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, count };
};

/**
 * How much of the grid a file claims, by how many images it holds: one image
 * is one cell, two or three a wide card, four and up a big square. A big card
 * may shrink a step to close a gap, so order holds without leaving holes; the
 * grid keeps it no wider than its columns.
 *
 * The more images, the more it resists shrinking: priority grows with the
 * count, logarithmically (1 → 1, 2 → 2, 4 → 3, 8 → 4, 40 → ~6.3), so a big
 * LIF keeps its square before a small file does, without drowning the rest.
 */
const spanOf = (images: number): { cols: BentoSpan; rows: BentoSpan; priority: number } => {
  const priority = 1 + Math.log2(Math.max(1, images));
  if (images >= 4) return { cols: { min: 1, ideal: 2 }, rows: { min: 1, ideal: 2 }, priority };
  if (images >= 2) return { cols: { min: 1, ideal: 2 }, rows: 1, priority };
  return { cols: 1, rows: 1, priority };
};

/** How many images were converted out of a file (counted on the server). */
const fileSeriesCount = (file: HomeFile) => file.seriesCount;

/**
 * A multi-series file names every series after itself ("scan.lif - Series 3"),
 * so there the tile shows the series identifier instead when the name only
 * repeats the file's. A single image keeps its name.
 */
const seriesLabel = (file: HomeFile, item: Series, multi: boolean) =>
  multi && item.series && item.dataset.name.startsWith(file.name.replace(/\.[^.]+$/, ""))
    ? item.series
    : undefined;

/**
 * The images as a golden spiral: the first takes φ of the space, the rest
 * share what is left, split the other way, and so on — each one smaller than
 * the one before.
 */
const GoldenTiles = ({
  file,
  items,
  multi,
  vertical = false,
}: {
  file: HomeFile;
  items: Series[];
  multi: boolean;
  vertical?: boolean;
}) => {
  const [first, ...rest] = items;
  const tile = (
    <SeriesMiniCard
      item={first.dataset}
      label={seriesLabel(file, first, multi)}
      fill
    />
  );
  if (rest.length === 0) return <div className="h-full min-h-0 w-full min-w-0">{tile}</div>;

  return (
    <div className={cn("flex h-full min-h-0 w-full min-w-0 gap-1.5", vertical && "flex-col")}>
      <div className="min-h-0 min-w-0" style={{ flex: `${PHI} 1 0` }}>
        {tile}
      </div>
      <div className="min-h-0 min-w-0" style={{ flex: "1 1 0" }}>
        <GoldenTiles file={file} items={rest} multi={multi} vertical={!vertical} />
      </div>
    </div>
  );
};

// The frame and its tints are core's (`core/ui/card-frame`): the table list and
// rekuest's agents draw the same cards.
const TONES = CARD_TONES;
type Tone = CardTone;

const TONE_BY_KIND: Partial<Record<LineageNodeKind, Tone>> = {
  [LineageNodeKind.File]: "file",
  [LineageNodeKind.Dataset]: "image",
  [LineageNodeKind.TableDataset]: "table",
  [LineageNodeKind.SparseDataset]: "table",
  [LineageNodeKind.MeshCollection]: "geometry",
  [LineageNodeKind.NetworkCollection]: "geometry",
};


/**
 * One file as a card, tinted with the brand colour so a file reads apart from
 * the images inside it. Its images fill the card; what does not fit the first
 * five is a "+N more" link to the file's page, which lists every series. A
 * file nothing was converted out of shows only its name and facts.
 */
const FileCard = ({ file }: { file: HomeFile }) => {
  const series: Series[] = file.derivedContainers.flatMap((link) =>
    link.container.__typename === "ArrayDataset"
      ? [{ id: link.id, dataset: link.container, series: link.seriesIdentifier }]
      : [],
  );
  // The query reads the first MAX_SHOWN series; the counts are the server's.
  const others = file.containerCount - file.seriesCount;
  const shown = series.slice(0, MAX_SHOWN);
  const hidden = file.seriesCount - shown.length;
  // The tiles ask for their own results; the card sums the ones it shows.
  const results = useHomeResultMap();
  const resultCount = new Set(
    shown.flatMap(({ dataset }) =>
      (results?.get(rootKey(LineageNodeKind.Dataset, dataset.id))?.results ?? []).map((node) => node.key),
    ),
  ).size;
  const facts = [
    file.seriesCount > 0 && `${file.seriesCount} ${file.seriesCount === 1 ? "image" : "images"}`,
    resultCount > 0 && `${resultCount} ${resultCount === 1 ? "result" : "results"}`,
    others > 0 && `${others} other`,
    file.size != null && formatBytes(file.size),
  ].filter((fact): fact is string => Boolean(fact));

  // The whole card is the FILE (its menu, drag payload, selection); the image
  // tiles inside are their own. Its burger sits top-right, clear of theirs.
  return (
    <MikroFile.Smart object={file} menuButton="top" className="h-full [container-type:normal]!">
      <CardFrame
        tone="file"
        icon={FileIcon}
        title={
          <MikroFile.DetailLink object={file} className="block min-w-0 hover:underline">
            <Name>{file.name}</Name>
          </MikroFile.DetailLink>
        }
        facts={facts}
        menu
      >
        {shown.length > 0 && <GoldenTiles file={file} items={shown} multi={file.seriesCount > 1} />}
        {hidden > 0 && (
          <MikroFile.DetailLink
            object={file}
            className="dark absolute bottom-1.5 right-1.5 z-10 rounded-full bg-background/60 px-2 py-0.5 text-xs text-foreground backdrop-blur hover:bg-background/80"
          >
            +{hidden} more
          </MikroFile.DetailLink>
        )}
      </CardFrame>
    </MikroFile.Smart>
  );
};

/**
 * An image that came on its own (an app or an agent wrote it straight in): the
 * file card's frame, its own tint, the picture filling it. The name and shape
 * are in the header, so the tile inside carries no caption of its own.
 */
const ImageCard = ({ dataset }: { dataset: ListArrayDatasetFragment }) => {
  const spatial = spatialSpecOf(dataset.spec);
  const axes = splitAxesBySpec(dataset.axisNames, dataset.shape, dataset.spec);
  const shape = formatAxes([...axes.spatial, ...axes.acquisition]);

  return (
    <CardFrame
      tone="image"
      icon={spatial?.icon ?? Grid3x3}
      iconLabel={spatial?.label}
      title={
        <MikroArrayDataset.DetailLink object={dataset} className="block min-w-0 hover:underline">
          <Name>{dataset.name}</Name>
        </MikroArrayDataset.DetailLink>
      }
      facts={shape ? [shape] : []}
    >
      <SeriesMiniCard item={dataset} fill caption={false} />
    </CardFrame>
  );
};

/**
 * Parentless data that is neither a file nor an image: a table uploaded on its
 * own, a mesh, a sparse matrix, a network. Its kind, its name, the one line
 * that says what it is, and how much was made from it, in the shared frame
 * with its kind's tint.
 */
const RootCard = ({ root, detail }: { root: Root; detail?: string }) => {
  const Icon = KIND_ICON[root.kind];
  const Smart = SMART_BY_KIND[root.kind];
  const results = useHomeResult(root.kind, root.id);
  const name = root.name.trim() || `Unnamed ${KIND_LABEL[root.kind].toLowerCase()}`;

  const title = Smart ? (
    <Smart.DetailLink object={{ id: root.id }} className="min-w-0 truncate after:absolute after:inset-0">
      {name}
    </Smart.DetailLink>
  ) : (
    <Link to={lineageLink(root.kind, root.id)} className="min-w-0 truncate after:absolute after:inset-0">
      {name}
    </Link>
  );
  const body = (
    <CardFrame
      tone={TONE_BY_KIND[root.kind] ?? "table"}
      icon={Icon}
      iconLabel={KIND_LABEL[root.kind]}
      title={title}
      facts={[
        detail ?? KIND_LABEL[root.kind],
        ...(results ? [<ResultCount key="results" kind={root.kind} id={root.id} results={results} plain />] : []),
      ]}
    >
      {/* The kind, large and faint: what fills the card where an image card
          has its picture, so a row of mixed cards keeps one rhythm. */}
      <div className="flex h-full items-center justify-center rounded-xl bg-background/40">
        <Icon className={cn("h-10 w-10 opacity-25", TONES[TONE_BY_KIND[root.kind] ?? "table"].icon)} />
      </div>
    </CardFrame>
  );

  return Smart ? (
    <Smart.Smart object={{ id: root.id }} menuButton className="h-full [container-type:normal]!">
      {body}
    </Smart.Smart>
  ) : (
    body
  );
};

/** The ids of one page of roots, by the list each kind's tiles come from. */
const idsOf = (roots: Root[], kind: LineageNodeKind) =>
  roots.filter((root) => root.kind === kind).map((root) => root.id);

/**
 * mikro's recent data: the newest parentless data of every kind, in one bento
 * grid, newest first. A file (an upload) holds the images converted out of it;
 * an image or a table that came on its own is its own card. What was computed
 * from any of them is reached from its card, never listed here itself — a
 * mask or a converted series has a parent, so it is not a root.
 *
 * Two requests: `HomeRoots` decides what is a root (on the server, from the
 * lineage), `HomeRootDetails` fetches each kind's tiles from its own list.
 *
 * `filters` is the home page's filter row, applied on the server so "Show
 * more" pages through the matching roots only. While it narrows, the section
 * says so, and an empty result says that nothing matched rather than vanishing.
 */
/** One page's answer, as its `RootsPage` reports it up. */
type PageAnswer = {
  roots: Root[];
  details: HomeRootDetailsQuery | undefined;
  /** The roots of THIS page's variables have come (not the previous filter's). */
  answered: boolean;
  error: ApolloError | undefined;
};

/**
 * One page of roots and its tiles, by offset: a page is its own request, so
 * "Show more" asks for the next twelve and nothing it already has (growing one
 * request's limit asked again for every root on screen, and stopped at the
 * server's page cap of 100 without saying so). Draws nothing itself; the grid
 * is laid out over all pages at once, so it reports up.
 */
const RootsPage = ({
  index,
  filters,
  onAnswer,
}: {
  index: number;
  filters: MeasuredRootFilter | undefined;
  onAnswer: (index: number, answer: PageAnswer) => void;
}) => {
  // cache-and-network so coming back after a converter ran shows what it wrote.
  const rootsQuery = useHomeRootsQuery({
    variables: { pagination: { offset: index * PAGE, limit: PAGE }, ...(filters ? { filters } : {}) },
    fetchPolicy: "cache-and-network",
  });
  // While a new filter loads, the old grid stays rather than blinking out.
  const roots = useMemo(
    () => (rootsQuery.data ?? rootsQuery.previousData)?.roots ?? [],
    [rootsQuery.data, rootsQuery.previousData],
  );
  const ids = useMemo(
    () => ({
      files: idsOf(roots, LineageNodeKind.File),
      datasets: idsOf(roots, LineageNodeKind.Dataset),
      tables: idsOf(roots, LineageNodeKind.TableDataset),
      sparse: idsOf(roots, LineageNodeKind.SparseDataset),
    }),
    [roots],
  );
  const detailsQuery = useHomeRootDetailsQuery({
    variables: {
      ...ids,
      hasFiles: ids.files.length > 0,
      hasDatasets: ids.datasets.length > 0,
      hasTables: ids.tables.length > 0,
      hasSparse: ids.sparse.length > 0,
    },
    skip: roots.length === 0,
    fetchPolicy: "cache-and-network",
  });
  const details = detailsQuery.data ?? detailsQuery.previousData;
  const answered = rootsQuery.data !== undefined;
  const failed = rootsQuery.error ?? detailsQuery.error;
  useEffect(() => {
    onAnswer(index, { roots, details, answered, error: failed });
  }, [index, roots, details, answered, failed, onAnswer]);
  return null;
};

export const RecentData = ({
  filters,
  onClear,
  title,
  empty,
}: {
  filters?: MeasuredRootFilter;
  onClear?: () => void;
  /** In place of "Recent data" / "Matching data". */
  title?: string;
  /** Said when nothing matches, in place of the home page's "Nothing matches these filters". */
  empty?: string;
}) => {
  const client = useMikro();
  const [pages, setPages] = useState(1);
  const { ref, count } = useColumnCount();
  const filtered = !!filters && Object.keys(filters).length > 0;
  // A new filter starts again at the first page.
  const [shownFilters, setShownFilters] = useState(filters);
  const [answers, setAnswers] = useState<readonly (PageAnswer | undefined)[]>([]);
  if (shownFilters !== filters) {
    setShownFilters(filters);
    setPages(1);
    // The first page keeps showing the old filter's roots until it answers.
    setAnswers((current) => current.slice(0, 1));
  }
  const onAnswer = useCallback((index: number, answer: PageAnswer) => {
    setAnswers((current) => {
      const next = current.slice(0);
      next[index] = answer;
      return next;
    });
  }, []);

  const loaded = useMemo(() => loadedPages(answers, pages), [answers, pages]);
  // A root a later page repeats (something new pushed the list down while
  // paging) is shown once.
  const roots = useMemo(() => {
    const seen = new Set<string>();
    return loaded.flatMap((answer) => answer.roots).filter((root) => !seen.has(root.key) && !!seen.add(root.key));
  }, [loaded]);
  const hasMore = hasMorePages(loaded, pages, PAGE);
  const rootsAnswered = loaded[0]?.answered ?? false;

  const byKey = useMemo(() => {
    const map = new Map<string, { file?: HomeFile; dataset?: ListArrayDatasetFragment; detail?: string }>();
    for (const { details } of loaded) {
      for (const file of details?.files ?? []) map.set(rootKey(LineageNodeKind.File, file.id), { file });
      for (const dataset of details?.arrayDatasets ?? [])
        map.set(rootKey(LineageNodeKind.Dataset, dataset.id), { dataset });
      for (const table of details?.tableDatasets ?? [])
        map.set(rootKey(LineageNodeKind.TableDataset, table.id), {
          detail: table.axisNames.length ? table.axisNames.join(" × ") : "measurement table",
        });
      for (const sparse of details?.sparseDatasets ?? [])
        map.set(rootKey(LineageNodeKind.SparseDataset, sparse.id), {
          detail: describeShape(sparse.axisNames, sparse.shape),
        });
    }
    return map;
  }, [loaded]);

  const pageRequests = Array.from({ length: pages }, (_, index) => (
    <RootsPage key={index} index={index} filters={filtered ? filters : undefined} onAnswer={onAnswer} />
  ));

  const error = loaded.find((answer) => answer?.error)?.error;
  if (error) {
    return (
      <HomeSection title={title ?? (filtered ? "Matching data" : "Recent data")}>
        {pageRequests}
        <div className="flex flex-col gap-2">
          <ErrorNote error={error} title="Couldn't load the recent data" />
          <button
            type="button"
            onClick={() => {
              void client
                .refetchQueries({ include: [HomeRootsDocument, HomeRootDetailsDocument] })
                .catch(() => undefined);
            }}
            className="self-start text-xs text-muted-foreground underline-offset-2 hover:underline"
          >
            Try again
          </button>
        </div>
      </HomeSection>
    );
  }

  // A root whose tile has not arrived (or another kind's list left it out) is
  // skipped rather than drawn as a hole. Meshes and networks need no tile
  // query: the root row says all their card says.
  const cards = roots.flatMap((root) => {
    const key = root.key;
    const entry = byKey.get(rootKey(root.kind, root.id));
    switch (root.kind) {
      case LineageNodeKind.File:
        return entry?.file
          ? [
              <BentoItem key={key} {...spanOf(fileSeriesCount(entry.file))}>
                <FileCard file={entry.file} />
              </BentoItem>,
            ]
          : [];
      case LineageNodeKind.Dataset:
        return entry?.dataset
          ? [
              <BentoItem key={key}>
                <ImageCard dataset={entry.dataset} />
              </BentoItem>,
            ]
          : [];
      case LineageNodeKind.TableDataset:
      case LineageNodeKind.SparseDataset:
        return entry
          ? [
              <BentoItem key={key}>
                <RootCard root={root} detail={entry.detail} />
              </BentoItem>,
            ]
          : [];
      default:
        return [
          <BentoItem key={key}>
            <RootCard root={root} />
          </BentoItem>,
        ];
    }
  });

  // The measuring div stays mounted while empty, so the column count is known
  // by the time the cards arrive.
  return (
    <div ref={ref} className="min-w-0">
      {pageRequests}
      {filtered && cards.length === 0 && rootsAnswered && (
        <HomeSection title={title ?? "Matching data"}>
          <p className="text-sm text-muted-foreground">
            {empty ?? "Nothing matches these filters."}{" "}
            {!empty && onClear && (
              <button type="button" onClick={onClear} className="underline-offset-2 hover:underline">
                Clear filters
              </button>
            )}
          </p>
        </HomeSection>
      )}
      {cards.length > 0 && (
        <HomeSection title={title ?? (filtered ? "Matching data" : "Recent data")}>
          <BentoGrid columns={count} rowHeight="11rem" style={{ gap: GAP }}>
            {cards}
          </BentoGrid>
          {hasMore && (
            <Button
              variant="ghost"
              size="sm"
              className="mt-2 text-muted-foreground"
              onClick={() => setPages((current) => current + 1)}
            >
              Show more
            </Button>
          )}
        </HomeSection>
      )}
    </div>
  );
};
