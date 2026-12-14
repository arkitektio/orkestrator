import { useDialog } from "@/core/dialogs/registry";
import { ObjectButton } from "@/core/smart/ObjectButton";
import { openInBrowser } from "@/core/util/openInBrowser";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAttachmentUrls, useDatalayerOrigin } from "../datalayer/attachments";
import { parseRecipients } from "../format";
import { buildSrcDoc, cidReferences, rewriteCidImages } from "../html";
import { MARK, markAnchors, splitText } from "../anchors";
import type { AnchorFragment } from "../api/graphql";
import { AnchorMark, anchorStructure } from "./Anchors";

const NO_ANCHORS: AnchorFragment[] = [];

/**
 * A mail's HTML in a sandboxed iframe. The sandbox allows no scripts, only
 * same-origin, so the page can size the frame to its content and catch link
 * clicks: web links open in the system browser, `mailto:` opens a new mail
 * from `account`. The frame never navigates. Anchors are marked in it; a
 * click on one opens its smart menu over the mark.
 */
export const HtmlBody = ({
  message,
  html,
  allowRemote,
  account,
  anchors = NO_ANCHORS,
}: {
  message: string;
  html: string;
  allowRemote: boolean;
  account?: string;
  anchors?: AnchorFragment[];
}) => {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(120);
  // The anchor clicked, and where its mark is in the frame.
  const [active, setActive] = useState<{ id: string; left: number; top: number; width: number; height: number } | null>(
    null,
  );
  const { openSheet } = useDialog();

  const cids = useMemo(() => cidReferences(html), [html]);
  const urls = useAttachmentUrls(message, cids.length > 0);
  const origin = useDatalayerOrigin();
  const srcDoc = useMemo(
    () => buildSrcDoc(rewriteCidImages(html, urls.byCid), { allowRemote, imageOrigins: origin ? [origin] : [] }),
    [html, urls, allowRemote, origin],
  );

  // Re-bound on every document the frame loads (each srcDoc change).
  const [loaded, setLoaded] = useState(0);
  useEffect(() => {
    const doc = frame.current?.contentDocument;
    if (!doc?.body) return;

    const measure = () => setHeight(Math.max(40, doc.documentElement.scrollHeight));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(doc.body);
    // Images change the height once they arrive.
    doc.querySelectorAll("img").forEach((img) => img.addEventListener("load", measure));

    const onClick = (event: MouseEvent) => {
      const mark = (event.target as Element | null)?.closest?.(`mark[${MARK}]`);
      if (mark) {
        event.preventDefault();
        const { left, top, width, height } = mark.getBoundingClientRect();
        setActive({ id: mark.getAttribute(MARK) ?? "", left, top, width, height });
        return;
      }
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (!link) return;
      event.preventDefault();
      const href = link.getAttribute("href") ?? "";
      if (/^https?:/i.test(href)) openInBrowser(href);
      else if (/^mailto:/i.test(href)) {
        const [to, query = ""] = href.slice("mailto:".length).split("?");
        const params = new URLSearchParams(query);
        openSheet(
          "kuvertcompose",
          {
            account,
            to: parseRecipients(decodeURIComponent(to)).recipients.map((r) => r.address),
            subject: params.get("subject") ?? undefined,
            body: params.get("body") ?? undefined,
          },
          { size: "large" },
        );
      }
    };
    doc.addEventListener("click", onClick);
    return () => {
      observer.disconnect();
      doc.removeEventListener("click", onClick);
    };
  }, [loaded, account, openSheet]);

  useEffect(() => {
    const body = frame.current?.contentDocument?.body;
    if (body) markAnchors(body, anchors);
  }, [loaded, anchors]);

  const anchor = active && anchors.find((a) => a.id === active.id);

  return (
    <div className="relative">
      <iframe
        ref={frame}
        title="Message"
        sandbox="allow-same-origin"
        srcDoc={srcDoc}
        onLoad={() => setLoaded((n) => n + 1)}
        style={{ height }}
        className="w-full rounded-lg bg-white"
      />
      {active && anchor && (
        <ObjectButton
          objects={[anchorStructure(anchor)]}
          open
          onOpenChange={(open) => {
            if (!open) setActive(null);
          }}
        >
          <span
            aria-hidden
            className="pointer-events-none absolute"
            style={{ left: active.left, top: active.top, width: active.width, height: active.height }}
          />
        </ObjectButton>
      )}
    </div>
  );
};

/** The plain-text body, for a mail without HTML, its anchors marked. */
export const TextBody = ({ text, anchors = NO_ANCHORS }: { text: string; anchors?: AnchorFragment[] }) => {
  const segments = useMemo(() => splitText(text, anchors), [text, anchors]);
  return (
    <div className="whitespace-pre-wrap break-words text-sm leading-relaxed">
      {segments.map((segment, i) => {
        const anchor = segment.anchor && anchors.find((a) => a.id === segment.anchor);
        return anchor ? (
          <AnchorMark key={i} anchor={anchor}>
            {segment.text}
          </AnchorMark>
        ) : (
          segment.text
        );
      })}
    </div>
  );
};
