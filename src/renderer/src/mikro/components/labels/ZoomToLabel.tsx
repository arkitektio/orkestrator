import { Check, Link2, ZoomIn } from "lucide-react";
import { useState } from "react";
import { CardSection } from "@/core/data/scene/layerui/cardControls";
import { useCopyUniversalLink } from "@/core/tabs/sharing/use-copy-universal-link";
import { AttributeServiceProvider } from "@/mikro/lib/attributes/AttributeServiceProvider";
import { useFocusLabel } from "./FocusLabelOnMount";
import { labelLink } from "./links";

/** A label layer card's "zoom to label": by the mask's box table, plus its shareable link. */
export const ZoomToLabelSection = ({ mask }: { mask: string }) => (
  <AttributeServiceProvider>
    <ZoomToLabelBody mask={mask} />
  </AttributeServiceProvider>
);

const ZoomToLabelBody = ({ mask }: { mask: string }) => {
  const [draft, setDraft] = useState("");
  // `attempt` counts submits, so asking for the same label again zooms again.
  const [asked, setAsked] = useState<{ label: number; attempt: number } | null>(null);
  const status = useFocusLabel(mask, asked?.label ?? null, asked?.attempt);
  const parsed = /^\d+$/.test(draft.trim()) ? Number(draft.trim()) : null;
  const { copy, copied } = useCopyUniversalLink({ pathname: labelLink(mask, parsed ?? 0) });

  return (
    <CardSection title="Zoom to label" hint={status?.text}>
      <form
        className="flex items-center gap-1"
        onSubmit={(event) => {
          event.preventDefault();
          if (parsed !== null) setAsked({ label: parsed, attempt: (asked?.attempt ?? 0) + 1 });
        }}
      >
        <input
          className="h-6 w-full min-w-0 rounded border border-border bg-transparent px-1.5 text-xs"
          inputMode="numeric"
          placeholder="Label id"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <button
          type="submit"
          className="shrink-0 rounded p-1 text-foreground/75 hover:text-foreground disabled:opacity-40"
          title="Zoom to this label"
          disabled={parsed === null}
        >
          <ZoomIn className="h-3 w-3" />
        </button>
        <button
          type="button"
          className="shrink-0 rounded p-1 text-foreground/75 hover:text-foreground disabled:opacity-40"
          title="Copy a link that opens this mask zoomed in on the label"
          disabled={parsed === null}
          onClick={() => void copy()}
        >
          {copied ? <Check className="h-3 w-3" /> : <Link2 className="h-3 w-3" />}
        </button>
      </form>
    </CardSection>
  );
};
