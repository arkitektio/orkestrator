import { reportError } from "@/core/notify";
import { cn } from "@/core/util/utils";
import { ImageIcon, Trash2 } from "lucide-react";
import type { ComponentType } from "react";
import { type Path, PathApi, type PluginConfig, type TElement } from "platejs";
import {
  createTPlatePlugin,
  PlateElement,
  type PlateEditor,
  type PlateElementProps,
  useEditorRef,
  useReadOnly,
  usePluginOption,
  useSelected,
} from "platejs/react";
import type { BlockCommand } from "./commands";

/**
 * Pictures in a document. The node names the picture by the id the host's
 * upload returned (`media`), never by a URL: a URL to stored media expires,
 * and the host is the one who can sign a fresh one. So the host plugs in two
 * things (`ImagePlugin.configure({ options: { upload, Picture } })`):
 * `upload(file)` stores a file and resolves to its id, `Picture` draws an id.
 */
export type TImageElement = TElement & {
  media?: string;
  /** Set while the file is uploading: the key of its local preview. */
  uploadId?: string;
  caption?: string;
  width?: ImageWidth;
};

export type PictureProps = { media: string; alt: string; className?: string };

const WIDTHS = { sm: "max-w-xs", md: "max-w-md", lg: "max-w-2xl", full: "max-w-full" } as const;
export type ImageWidth = keyof typeof WIDTHS;
const WIDTH_LABELS: Record<ImageWidth, string> = { sm: "S", md: "M", lg: "L", full: "Full" };

/** The largest picture the editor uploads. */
export const MAX_IMAGE_BYTES = 25 * 1024 * 1024;

/**
 * Local previews, by upload key and then by the id the upload returned: a
 * picture shows the moment it is dropped in, and keeps showing after its
 * upload finishes, before the host has heard of its id.
 */
const previews = new Map<string, string>();
/** Finished uploads, by upload key: an undo or redo that brings back a node still marked uploading is named from here. */
const finished = new Map<string, string>();

type ImageConfig = PluginConfig<
  "img",
  {
    upload: ((file: File) => Promise<string>) | null;
    Picture: ComponentType<PictureProps> | null;
  }
>;

const Missing = ({ className }: { className?: string }) => (
  <div className={cn("flex aspect-video w-full items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground", className)}>
    <ImageIcon className="mr-1.5 size-4" /> Picture not available
  </div>
);

const ImageElement = (props: PlateElementProps<TImageElement>) => {
  const { element } = props;
  const editor = useEditorRef();
  const readOnly = useReadOnly();
  const selected = useSelected();
  const Picture = usePluginOption(ImagePlugin, "Picture");
  const width: ImageWidth = element.width ?? "lg";
  const preview = previews.get(element.uploadId ?? "") ?? previews.get(element.media ?? "");
  const alt = element.caption || "Picture";

  const set = (patch: Partial<TImageElement>) => editor.tf.setNodes<TImageElement>(patch, { at: editor.api.findPath(element) });

  const picture = preview ? (
    <img src={preview} alt={alt} className={cn("w-full rounded-md", element.uploadId && "opacity-60")} />
  ) : element.media && Picture ? (
    <Picture media={element.media} alt={alt} className="w-full rounded-md" />
  ) : (
    <Missing />
  );

  return (
    <PlateElement {...props} className="my-3">
      <figure contentEditable={false} className={cn("relative", WIDTHS[width])}>
        <div className={cn("rounded-md", selected && !readOnly && "ring-2 ring-primary ring-offset-2 ring-offset-background")}>{picture}</div>
        {element.uploadId && <span className="absolute top-2 left-2 rounded bg-background/80 px-1.5 py-0.5 text-xs">Uploading…</span>}
        {!readOnly && selected && (
          <div className="absolute top-2 right-2 flex items-center gap-0.5 rounded-md border bg-background/95 p-0.5 text-xs shadow-sm">
            {(Object.keys(WIDTHS) as ImageWidth[]).map((w) => (
              <button
                key={w}
                type="button"
                aria-pressed={w === width}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => set({ width: w })}
                className={cn("rounded px-1.5 py-0.5 hover:bg-muted", w === width && "bg-muted font-medium")}
              >
                {WIDTH_LABELS[w]}
              </button>
            ))}
            <button
              type="button"
              aria-label="Remove picture"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor.tf.removeNodes({ at: editor.api.findPath(element) })}
              className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
        )}
        {readOnly ? (
          element.caption && <figcaption className="mt-1.5 text-xs text-muted-foreground">{element.caption}</figcaption>
        ) : (
          <input
            value={element.caption ?? ""}
            onChange={(e) => set({ caption: e.target.value })}
            onKeyDown={(e) => e.stopPropagation()}
            placeholder="Caption"
            aria-label="Caption"
            className="mt-1.5 w-full bg-transparent text-xs text-muted-foreground outline-none placeholder:text-muted-foreground/50"
          />
        )}
      </figure>
      {props.children}
    </PlateElement>
  );
};

const isPicture = (file: File) => file.type.startsWith("image/");

/** Where an upload's picture is now, if it is still in the document. */
const findUpload = (editor: PlateEditor, uploadId: string) =>
  editor.api.node<TImageElement>({ at: [], match: (n) => (n as TImageElement).uploadId === uploadId })?.[1];

/** Name a finished upload's picture by its id. Not an edit of its own: ⌘Z skips it, so it can never go back to "uploading". */
const settle = (editor: PlateEditor, path: Path, media: string) =>
  editor.tf.withoutSaving(() => {
    editor.tf.setNodes<TImageElement>({ media }, { at: path });
    editor.tf.unsetNodes("uploadId", { at: path });
  });

/**
 * Put `files` in as pictures: at `at`, or after the caret's block (in its
 * place when that is empty). Each shows at once and is named by its id once
 * uploaded; a failed upload takes its picture out again and says why.
 */
export const insertImageFiles = (editor: PlateEditor, files: Iterable<File>, { at }: { at?: Path } = {}) => {
  const upload = editor.getOptions(ImagePlugin).upload;
  if (!upload) return;
  let next = at;
  for (const file of files) {
    if (!isPicture(file)) continue;
    if (file.size > MAX_IMAGE_BYTES) {
      reportError(new Error(`${file.name} is ${Math.round(file.size / 1024 / 1024)} MB; a picture is at most ${MAX_IMAGE_BYTES / 1024 / 1024} MB`), "Couldn't add the picture");
      continue;
    }
    const uploadId = crypto.randomUUID();
    previews.set(uploadId, URL.createObjectURL(file));
    const node: TImageElement = { type: ImagePlugin.key, uploadId, caption: "", children: [{ text: "" }] };

    if (next) {
      editor.tf.insertNodes(node, { at: next });
      next = PathApi.next(next);
    } else {
      const entry = editor.api.block();
      if (entry && editor.api.isEmpty(entry[0]) && entry[0].type === "p") {
        editor.tf.replaceNodes(node, { at: entry[1] });
      } else {
        editor.tf.insertNodes(node, { at: entry ? PathApi.next(entry[1]) : undefined, select: true });
      }
    }

    upload(file).then(
      (media) => {
        finished.set(uploadId, media);
        previews.set(media, previews.get(uploadId)!);
        const path = findUpload(editor, uploadId);
        if (path) settle(editor, path, media);
      },
      (error) => {
        URL.revokeObjectURL(previews.get(uploadId) ?? "");
        previews.delete(uploadId);
        const path = findUpload(editor, uploadId);
        if (path) editor.tf.withoutSaving(() => editor.tf.removeNodes({ at: path }));
        reportError(error, `Couldn't upload ${file.name}`);
      },
    );
  }
};

const picturesIn = (data: DataTransfer | null) => Array.from(data?.files ?? []).filter(isPicture);

/**
 * The picture block. Plug in `upload` and `Picture` to use it; a pasted or
 * dropped picture is uploaded too. Without `upload` it only draws pictures.
 */
export const ImagePlugin = createTPlatePlugin<ImageConfig>({
  key: "img",
  // Before Markdown and HTML paste: a copied picture often brings its own HTML along.
  priority: 1000,
  node: { isElement: true, isVoid: true, component: ImageElement },
  options: { upload: null, Picture: null },
  handlers: {
    onPaste: ({ editor, event }) => {
      const files = picturesIn(event.clipboardData);
      if (!files.length || !editor.getOptions(ImagePlugin).upload) return false;
      event.preventDefault();
      insertImageFiles(editor as PlateEditor, files);
      return true;
    },
    onDrop: ({ editor, event }) => {
      const files = picturesIn(event.dataTransfer);
      if (!files.length || !editor.getOptions(ImagePlugin).upload) return false;
      event.preventDefault();
      const range = editor.api.findEventRange(event);
      if (range) editor.tf.select(range);
      insertImageFiles(editor as PlateEditor, files);
      return true;
    },
  },
}).overrideEditor(({ editor, tf: { normalizeNode } }) => ({
  transforms: {
    // A picture that is neither stored nor uploading cannot be saved: a Markdown or
    // HTML image pasted by its URL, or an upload that failed. An undo or redo can
    // bring back one marked uploading whose upload has since finished: name it.
    normalizeNode(entry, options) {
      const [node, path] = entry as [TImageElement, Path];
      if (node.type === ImagePlugin.key && !node.media) {
        const media = node.uploadId ? finished.get(node.uploadId) : undefined;
        if (media) return settle(editor as PlateEditor, path, media);
        if (!node.uploadId || !previews.has(node.uploadId)) return editor.tf.removeNodes({ at: path });
      }
      return normalizeNode(entry, options);
    },
  },
}));

/** "Picture" for the slash menu and Insert: pick image files to upload. */
export const IMAGE_COMMAND: BlockCommand = {
  id: "img",
  label: "Picture",
  group: "Media",
  icon: ImageIcon,
  keywords: ["image", "photo", "figure", "upload"],
  run: (editor) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.multiple = true;
    input.onchange = () => insertImageFiles(editor, Array.from(input.files ?? []));
    input.click();
  },
};
