import { ModulePageList } from "@/core/layout/ModuleHome";
import { KNOWLEDGE_GROUP } from "@/mikro/navLinks";

/**
 * The Knowledge page's sidebar: its pages (Specimens, Structures, Reagents, Projects, Entities,
 * Kinds, Storage, Protocols, Measurements…), as mikro's home lists the rest of mikro's. No
 * counts: nothing on the server counts them yet.
 */
export const KnowledgeNavSidebar = () => (
  <ModulePageList moduleKey="mikro" only={[KNOWLEDGE_GROUP]} className="p-2" />
);
