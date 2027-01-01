import { useMemo, type ReactElement, type ReactNode } from "react";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/core/ui/hover-card";
import { BehaviourType, ChannelEvidence, useChannelLabellingQuery, useKindCurvesQuery, type KindCurvesQuery } from "@/mikro/api/graphql";
import { ByItsLight, Candidates, Conflict, dyeOrigin } from "@/mikro/components/entity/ChannelAnswers";
import { SpectraPrompt } from "@/mikro/components/entity/SpectraPrompt";
import { SpectrumPlot } from "@/mikro/components/entity/SpectrumPlot";
import { toNanometers } from "@/mikro/components/lightpath/lightPathModel";
import { channelLight } from "@/mikro/lib/fluorophores/channelLight";
import { lightText } from "@/mikro/lib/fluorophores/channelName";
import type { DyeSpectrum, Point } from "@/mikro/lib/fluorophores/spectrum";
import { useDatasetRecording } from "@/mikro/lib/recording/useRecording";
import { cascadesOf, dyesOf, type LegendEntry, type Reading } from "./legendEntries";

type Curve = KindCurvesQuery["entityKinds"][number]["behaviours"][number]["emissionCurve"];

const pointsOf = (curve: Curve): Point[] =>
  (curve ?? []).flatMap(({ wavelength, value }): Point[] => {
    const nm = toNanometers(wavelength);
    return nm === null ? [] : [[nm, value]];
  });

const spectraOf = (kinds: KindCurvesQuery["entityKinds"]): DyeSpectrum[] =>
  kinds.flatMap(({ id, label, behaviours }) =>
    behaviours
      .filter(({ type, attribute }) => type === BehaviourType.Fluoresces && !attribute)
      .map((glow) => ({
        id: `${id}:${glow.id}`,
        label,
        excitation: pointsOf(glow.excitationCurve),
        emission: pointsOf(glow.emissionCurve),
        peaks: { excitation: toNanometers(glow.excitation), emission: toNanometers(glow.emission) },
      })),
  );

/** From the target down to the dye: each binds, or bears, the one below it. */
const Cascade = ({ steps, color }: { steps: readonly { id: string; label: string }[]; color: string }) => (
  <ol>
    {steps.map(({ id, label }, index) => {
      const last = index === steps.length - 1;
      return (
        <li key={`${id}-${index}`} className="relative flex items-center gap-2 py-0.5">
          {!last && <span className="absolute left-[4.5px] top-1/2 h-full w-px bg-foreground/20" />}
          <span
            className="relative size-2.5 shrink-0 rounded-full border border-foreground/30 bg-popover"
            style={last ? { background: color } : undefined}
          />
          <span className={index === 0 ? "text-sm font-medium" : "text-muted-foreground"}>{label}</span>
        </li>
      );
    })}
  </ol>
);

/**
 * A legend line unfolded: how the colour comes to stand for its target, and the
 * dye's spectrum with the light the channel was recorded with on it. Mounted
 * while it is open, so the curves are only asked for then.
 */
export const ChannelLegendCard = ({ entry, reading, title }: { entry: LegendEntry; reading: Reading | undefined; title: string }) => {
  const cascades = cascadesOf(reading);
  const dyes = dyesOf(reading);
  const ids = dyes.map(({ id }) => id);
  const { data } = useKindCurvesQuery({ variables: { ids }, skip: ids.length === 0, fetchPolicy: "cache-first" });
  const recorded = useDatasetRecording(entry.dataset);
  const { data: labelled } = useChannelLabellingQuery({ variables: { dataset: entry.dataset }, fetchPolicy: "cache-first" });
  const onSample = labelled?.channelLabelling.dyes ?? [];
  const origins = onSample.filter(({ kind }) => ids.includes(kind.id)).flatMap((dye) => dyeOrigin(dye) ?? []);
  // Of a fluorescence channel no dye was found for, on a sample that is known.
  const unmatched =
    !!labelled?.channelLabelling.entities.length &&
    !!reading &&
    !reading.transmitted &&
    reading.fluorophores.length + reading.candidates.length + reading.shows.length === 0;
  const light = useMemo(() => channelLight(recorded, entry.channel), [recorded, entry.channel]);
  const spectra = useMemo(() => spectraOf(data?.entityKinds ?? []), [data]);
  const lit = lightText(light);
  // Read off the light alone: somebody confirms it, beside the reason.
  const byLight = reading?.fluorophores.filter(({ source }) => source === ChannelEvidence.Spectrum) ?? [];
  const reasons = dyes.filter(({ id, reason }) => reason && !byLight.some(({ kind }) => kind.id === id));
  const possible = [
    // One the channel was not matched to may be so with its whole spectrum.
    ...(unmatched ? onSample.map(({ kind }) => kind.id) : []),
    ...(reading?.fluorophores ?? []).map(({ kind }) => kind.id),
    ...(reading?.candidates ?? []).map(({ id }) => id),
  ];
  const called = entry.name ?? reading?.name?.trim();
  return (
    <div className="grid gap-3">
      <div>
        {cascades.length > 0 ? (
          cascades.map((steps) => <Cascade key={steps.map(({ id }) => id).join("-")} steps={steps} color={entry.color} />)
        ) : (
          <Cascade steps={[{ id: "name", label: title }]} color={entry.color} />
        )}
        {called && called !== title && <p className="mt-1 text-muted-foreground">Channel “{called}”</p>}
      </div>
      {(spectra.length > 0 || light) && <SpectrumPlot dyes={spectra} light={light} />}
      {(lit || reasons.length > 0 || origins.length > 0 || unmatched) && (
        <div className="grid gap-0.5 text-muted-foreground">
          {lit && <p>{lit}</p>}
          {reasons.map(({ id, reason }) => <p key={id}>{reason}</p>)}
          {origins.map((origin) => <p key={origin}>{origin}</p>)}
          {unmatched && (
            <p>
              {onSample.length > 0
                ? `On the sample, but not matched to this channel: ${onSample.map(({ kind }) => kind.label).join(", ")}`
                : "No dye is on record for the sample."}
            </p>
          )}
        </div>
      )}
      {reading && byLight.map((shown) => <ByItsLight key={shown.kind.id} dataset={entry.dataset} reading={reading} shown={shown} />)}
      {reading?.conflict && <Conflict>{reading.conflict}</Conflict>}
      {reading && reading.candidates.length > 0 && <Candidates dataset={entry.dataset} reading={reading} />}
      {possible.length > 0 && <SpectraPrompt ids={[...new Set(possible)]} />}
    </div>
  );
};

/** What mikro says of one channel of a dataset; one request for all that ask. */
export const useChannelReading = (dataset: string, channel: number | null): Reading | undefined => {
  const { data } = useChannelLabellingQuery({ variables: { dataset }, fetchPolicy: "cache-first" });
  return data?.channelLabelling.channels.find(({ index }) => (index ?? null) === channel);
};

/** A legend's line (`children`, one element), unfolding into `card`. */
export const LegendHover = ({ card, side, children }: { card: ReactNode; side: "left" | "right"; children: ReactElement }) => (
  <HoverCard openDelay={150} closeDelay={200}>
    <HoverCardTrigger asChild>{children}</HoverCardTrigger>
    {/* React hands a click in here on to what the line sits in: a layer's row would fold. */}
    <HoverCardContent side={side} align="end" sideOffset={12} className="w-80 p-3" onClick={(event) => event.stopPropagation()}>
      {card}
    </HoverCardContent>
  </HoverCard>
);

/** Unfolds a channel's card over whatever names it (`children`, one element). */
export const ChannelLegendHover = ({
  entry,
  reading,
  title,
  side,
  children,
}: {
  entry: LegendEntry;
  reading: Reading | undefined;
  title: string;
  side: "left" | "right";
  children: ReactElement;
}) => (
  <LegendHover side={side} card={<ChannelLegendCard entry={entry} reading={reading} title={title} />}>
    {children}
  </LegendHover>
);
