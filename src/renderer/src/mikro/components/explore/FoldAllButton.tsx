/** "Fold all back to …": the canvas back to where it opened, kept small in a corner panel. */
export const FoldAllButton = ({ name, onClick }: { name?: string | null; onClick: () => void }) => (
  <button
    type="button"
    className="self-start underline-offset-2 hover:text-foreground hover:underline"
    onClick={onClick}
  >
    Fold all back to {name || "the start"}
  </button>
);
