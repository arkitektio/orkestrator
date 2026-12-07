import { useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Waypoints } from "lucide-react";
import { spatialAxisTriple } from "@/core/data/scene/coords/transformGraph";
import { renderQueryState } from "@/core/layout/routes/queryState";
import { PageLayout } from "@/core/layout/PageLayout";
import { Sidebars } from "@/core/layout/Sidebars";
import { MikroCoordinateSystem } from "@/core/linkers";
import { Input } from "@/core/ui/input";
import {
  usePreviewSceneQuery,
  useRegisterTargetOptionsQuery,
  type SceneFragment,
} from "../api/graphql";
import { coordinateRegistrationLink } from "../components/registration/entry";
import { correspondAxes } from "../components/registration/math/draftEdge";
import type { StagingPair, StagingSystem } from "../components/registration/staging/context";
import { RegistrationStaging } from "../components/registration/staging/RegistrationStaging";
import { stageScenes } from "../components/registration/staging/stagingScene";
import { Scene } from "../components/scene/Scene";
import { MIKRO_HELP } from "../help";

/**
 * Align two coordinate systems — `/mikro/coordinatesystems/:id/register?with=:other`.
 *
 * `:id` is held still, `other` is moved onto it by hand, and nothing connects
 * the two until Create. The picture is the server's PREVIEW of a scene over
 * each (`previewScene`), merged into one that is saved nowhere
 * (`registration/staging/stagingScene.ts`): what lives in `:id` as it is, what
 * lives in `other` under the draft.
 *
 * A page of its own, like `SceneRegistrationPage`, for the same reason: it is
 * a task with a draft and a Create, not a way of looking at a space. That
 * page adjusts a registration that exists, on a saved scene; this one makes
 * the first one.
 */

const systemOf = (scene: SceneFragment): StagingSystem | null => {
  const world = scene.worldCoordinateSystem;
  return world ? { id: world.id, name: world.name, axes: world.axes } : null;
};

/** `no-cache`: a preview's ids are negative and two previews share them. */
const usePreview = (coordinateSystem: string) =>
  usePreviewSceneQuery({
    variables: { input: { coordinateSystem } },
    fetchPolicy: "no-cache",
    // `asAffine` errors for a layer that will not condense; the rest of the
    // preview still stands, as for a saved scene.
    errorPolicy: "all",
  });

const Staging = (props: { fixedId: string; movingId: string }) => {
  const fixedQuery = usePreview(props.fixedId);
  const movingQuery = usePreview(props.movingId);
  const fixed = fixedQuery.data?.previewScene;
  const moving = movingQuery.data?.previewScene;

  const staged = useMemo(() => {
    if (!fixed || !moving) return null;
    const fixedSystem = systemOf(fixed);
    const movingSystem = systemOf(moving);
    if (!fixedSystem || !movingSystem) return null;
    const correspondence = correspondAxes({
      fixed: { axes: fixedSystem.axes, spatial: spatialAxisTriple(fixed.worldCoordinateSystem ?? undefined) },
      moving: { axes: movingSystem.axes, spatial: spatialAxisTriple(moving.worldCoordinateSystem ?? undefined) },
    });
    const pair: StagingPair = { fixed: fixedSystem, moving: movingSystem, correspondence };
    const scene = stageScenes({
      fixed,
      moving,
      correspondence,
      // Not a row: the pair names the picture, so its view settings are its own.
      id: `staging:${fixedSystem.id}:${movingSystem.id}`,
      name: `${movingSystem.name} in ${fixedSystem.name}`,
    });
    return { pair, scene };
  }, [fixed, moving]);

  const pending = renderQueryState(fixedQuery) ?? renderQueryState(movingQuery);
  if (pending !== undefined) return pending;
  if (!staged) return null;
  const { pair, scene } = staged;

  return (
    <Scene.Provider scene={scene}>
      {/* Above the sidebar tabs: a tab unmounts while another is showing, and
          a glance at the Layers tab must not end the session. */}
      <RegistrationStaging.Provider pair={pair}>
        <MikroCoordinateSystem.ModelPage
          overlay
          object={{ id: pair.fixed.id }}
          help={MIKRO_HELP.coordinateRegistration}
          title={`Align · ${pair.moving.name} → ${pair.fixed.name}`}
          additionalSidebars={
            <>
              <Sidebars.Tab label="Registration"><RegistrationStaging.Sidebar /></Sidebars.Tab>
              {/* Aligning means comparing: contrast, channels and visibility
                  of BOTH sides have to be within reach. */}
              <Sidebars.Tab label="Layers"><Scene.LayersSidebar /></Sidebars.Tab>
            </>
          }
          defaultSidebar="Registration"
          sidebarKey="CoordinateRegistration"
          chat={false}
        >
          <div className="relative h-full w-full">
            <Scene.Viewport inCanvas={<RegistrationStaging.CanvasLayer />} />
            <div className="dark text-foreground pointer-events-auto absolute left-3 top-3 z-40 flex w-[50%] flex-col gap-0.5">
              <div className="text-xs font-medium uppercase tracking-wide text-warning">
                Aligning · nothing is saved yet
              </div>
              <MikroCoordinateSystem.DetailLink
                object={{ id: pair.moving.id }}
                className="truncate break-all text-3xl font-semibold leading-tight"
              >
                {pair.moving.name}
              </MikroCoordinateSystem.DetailLink>
              <div className="text-sm text-muted-foreground">
                into{" "}
                <MikroCoordinateSystem.DetailLink object={{ id: pair.fixed.id }} className="underline-offset-2 hover:underline">
                  {pair.fixed.name}
                </MikroCoordinateSystem.DetailLink>
              </div>
            </div>
          </div>
        </MikroCoordinateSystem.ModelPage>
      </RegistrationStaging.Provider>
    </Scene.Provider>
  );
};

/** No partner named yet: which coordinate system moves onto this one? */
const PickMoving = (props: { fixedId: string }) => {
  const [search, setSearch] = useState("");
  const query = useRegisterTargetOptionsQuery({
    variables: { search: search || undefined, exclude: [props.fixedId] },
  });
  const options = (query.data ?? query.previousData)?.options ?? [];

  return (
    <PageLayout title="Align a coordinate system">
      <div className="mx-auto flex w-full max-w-lg flex-col gap-3 p-6">
        <div className="text-sm text-muted-foreground">
          Choose the coordinate system to move onto this one. Both are shown in one picture, and nothing is saved
          until you create the registration.
        </div>
        <Input
          autoFocus
          placeholder="Search coordinate systems…"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <div className="flex flex-col gap-1">
          {options.map((option) => (
            <Link
              key={option.value}
              to={coordinateRegistrationLink(props.fixedId, option.value)}
              className="flex items-center gap-2 rounded border border-border px-3 py-2 text-sm hover:bg-accent"
            >
              <Waypoints className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="truncate">{option.label}</span>
            </Link>
          ))}
          {renderQueryState(query)}
          {query.data && !options.length && (
            <div className="text-xs text-muted-foreground">No coordinate system matches.</div>
          )}
        </div>
      </div>
    </PageLayout>
  );
};

const Page = () => {
  const { id } = useParams<{ id: string }>();
  const [params] = useSearchParams();
  const other = params.get("with");
  if (!id) return null;
  if (!other || other === id) return <PickMoving fixedId={id} />;
  // Keyed by the pair: a swap is another session over another picture.
  return <Staging key={`${id}:${other}`} fixedId={id} movingId={other} />;
};

export default Page;
