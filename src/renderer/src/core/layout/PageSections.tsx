import { useRoles } from "@/core/connection/roles";
import { pageSectionsFor } from "@/core/modules/registries";
import type { PageSection } from "@/core/modules/host/define";
import { useModuleHostVersion } from "@/core/modules/host/host";
import { smartRegistry } from "@/core/smart/registry";
import type { Identifier, Object } from "@/core/types";

type SectionsProps = {
  identifier: Identifier;
  object: Object;
  /** Called when a section changed the object, so the page can refetch. */
  onChanged?: () => unknown;
};

/**
 * What other modules add to this model's page (`section` surfaces, a module's
 * `pageSections` builtin). The page names a place; the modules decide what
 * goes there. Nothing is imported from the contributing module, and each
 * section sits behind its own module's guard.
 */
export const PageSections = ({
  identifier,
  object,
  placement,
  onChanged,
}: SectionsProps & { placement: PageSection["placement"] }) => {
  useModuleHostVersion();
  const { roles } = useRoles();
  return (
    <>
      {pageSectionsFor(identifier, { placement, slot: null }, smartRegistry.isDatum(identifier), roles).map(
        ({ id, Component }) => (
          <Component key={id} identifier={identifier} object={object} onChanged={onChanged} />
        ),
      )}
    </>
  );
};

/** The contents of a host-drawn sidebar ("knowledge", "comments", "chat") for one model. */
export const SlotSections = ({
  identifier,
  object,
  slot,
}: SectionsProps & { slot: NonNullable<PageSection["slot"]> }) => {
  useModuleHostVersion();
  const { roles } = useRoles();
  return (
    <>
      {pageSectionsFor(identifier, { slot }, smartRegistry.isDatum(identifier), roles).map(({ id, Component }) => (
        <Component key={id} identifier={identifier} object={object} />
      ))}
    </>
  );
};

/** Whether any module fills a host slot for this model: a tab that would be empty is not drawn. */
export const useHasSlotSections = (identifier: Identifier, slot: NonNullable<PageSection["slot"]>): boolean => {
  useModuleHostVersion();
  const { roles } = useRoles();
  return pageSectionsFor(identifier, { slot }, smartRegistry.isDatum(identifier), roles).length > 0;
};
