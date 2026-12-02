import { reportErrorAs } from "@/core/notify";
import { Button } from "@/core/ui/button";
import { ButtonGroup } from "@/core/ui/button-group";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/core/ui/dropdown-menu";
import { ChartSpline, ChevronDown, Eye, Grid3x3 } from "lucide-react";
import { VisualizationKind } from "../../api/graphql";
import {
  KIND_NOUN,
  optionPhrase,
  useVisualizationOptions,
  useVisualizeLens,
  type VisualizationOption,
} from "../../lib/visualize";

const KIND_ICON = {
  [VisualizationKind.Chart]: ChartSpline,
  [VisualizationKind.Grid]: Grid3x3,
  [VisualizationKind.Scene]: Eye,
} as const;

/**
 * Show one lens as whichever composition fits it, and say which before the
 * click: "Visualize as chart" for a spectrum, "Visualize as scene" for an
 * image. The server decides (`visualizationOptions`): the lens' own space when
 * that can be shown, and for a line the nearest space it is registered into
 * that a chart can be laid along. A spectrum in pixels has no unit to read a
 * wavelength off, so its own space shows nothing; registered into nanometres
 * it is a chart there.
 *
 * The main button takes the server's choice. With other spaces in reach the
 * chevron lists every one, each with what it would make or, greyed, why
 * nothing can be shown there.
 *
 * A scene in a registered space is the caller's to make when it passes
 * `stageSceneIn`: the dataset page stages the whole neighbourhood there and
 * nominates it, which is not what showing one lens means. Everything else goes
 * through `autoVisualize`; a chart or a grid opens on its own page.
 */
export const VisualizeControl = ({
  lens,
  onScene,
  stageSceneIn,
  staging = false,
  errorTitle,
  size = "default",
  variant = "default",
}: {
  /** The lens to show. Nothing renders without one. */
  lens: string | undefined;
  /** A scene made here, once the page's queries hold it. */
  onScene: (sceneId: string) => void;
  stageSceneIn?: (world: string) => Promise<unknown>;
  /** The caller's `stageSceneIn` is running. */
  staging?: boolean;
  errorTitle: string;
  size?: "default" | "sm";
  variant?: "default" | "outline";
}) => {
  const { options, chosen } = useVisualizationOptions(lens);
  const [visualize, visualizing] = useVisualizeLens(onScene);
  const loading = visualizing || staging;

  if (!lens) return null;

  const show = (option?: VisualizationOption) =>
    void (
      option?.kind === VisualizationKind.Scene && !option.own && stageSceneIn
        ? stageSceneIn(option.world.id)
        : visualize(lens, option?.world.id)
    ).catch(reportErrorAs(errorTitle));

  // Answered, and no space shows it: the backdrop says why, the button stays
  // for nothing.
  const nothing = options.length > 0 && !chosen;
  const Icon = chosen?.kind ? KIND_ICON[chosen.kind] : Eye;
  const label = loading
    ? "Visualizing…"
    : chosen?.kind
      ? `Visualize as ${KIND_NOUN[chosen.kind]}`
      : "Visualize";

  const main = (
    <Button size={size} variant={variant} disabled={loading || nothing} onClick={() => show()}>
      <Icon className="mr-2 h-4 w-4" />
      {label}
    </Button>
  );

  if (options.length <= 1) return main;

  return (
    <ButtonGroup>
      {main}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            size={size}
            variant={variant}
            disabled={loading}
            aria-label="Show it in another space"
            className="px-2"
          >
            <ChevronDown className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="center" className="w-72">
          <DropdownMenuLabel>Show it in</DropdownMenuLabel>
          {options.map((option) => (
            <DropdownMenuItem
              key={option.world.id}
              disabled={!option.kind || loading}
              onSelect={() => show(option)}
              className="flex flex-col items-start gap-0.5"
            >
              <span className="w-full truncate">
                {option.own ? "Its own space" : option.world.name}
              </span>
              {/* A disabled item takes no pointer, so the reason is written
                  out rather than left to a tooltip. */}
              <span className="line-clamp-3 text-xs text-muted-foreground">
                {option.kind ? `as ${optionPhrase(option)}` : option.reason}
              </span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </ButtonGroup>
  );
};
