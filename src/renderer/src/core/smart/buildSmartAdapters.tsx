import { Object, Identifier } from "@/core/types";
import type { RelatedContext } from "./extensions/types";
import React from "react";

export type SmartObjectContext<T extends Object = Object> = {
  identifier: Identifier;
  object: T;
};

export type SmartModelPage<T extends Object = Object> = {
  children?: React.ReactNode;
  object: T;
  title?: React.ReactNode;
  sidebars?: React.ReactNode;
  /** Extra `<Sidebars.Tab>` elements appended after the default rail tabs. */
  additionalSidebars?: React.ReactNode;
  /** Page-specific help, shown as the rail's last "Help" tab. */
  help?: React.ReactNode;
  actions?: React.ReactNode;
  pageActions?: React.ReactNode;
  /** A canvas page — see PageLayout's `overlay` prop. */
  overlay?: boolean;
  /** The rail tab to open when nothing valid is remembered. */
  defaultSidebar?: string;
  /** Own persistence key for the remembered rail tab (default "DetailModel"). */
  sidebarKey?: string;
  /** `false` drops the auto-appended Chat tab (a room page is already the chat). */
  chat?: boolean;
  /** What the page also stands for in the ⌘K palette (a container's whole lens). */
  related?: RelatedContext[];
  /** What a breadcrumb reads as in place of its path segment (an id → the object's name) — see PageLayout. */
  crumbs?: Readonly<Record<string, React.ReactNode>>;
  /** Where the object sits, as crumbs before it (a box's freezer, an entity's parent) — see PageLayout. */
  trail?: readonly { to: string; label: React.ReactNode }[];
  callback?: (object: T) => void;
};

export type SmartListPageProps<T extends Object = Object> = {
  children?: React.ReactNode;
  title?: React.ReactNode;
  /** The list page header's line; defaults to the model's manifest description. */
  description?: React.ReactNode;
  /** `false` leaves the list page header out. */
  header?: boolean;
  help?: React.ReactNode;
  sidebars?: React.ReactNode;
  pageActions?: React.ReactNode;
  callback?: (object: T) => void;
};

export type SmartObjectButtonProps<T extends Object = Object> = {
  object: T;
  children?: React.ReactNode;
  [key: string]: any;
};

export type SmartNewButtonProps = {
  children?: React.ReactNode;
  [key: string]: any;
};

export interface SmartBuilderAdapters {
  renderKnowledge: (context: SmartObjectContext) => React.ReactNode;
  renderTinyKnowledge: (context: SmartObjectContext) => React.ReactNode;
  renderModelPage: (
    props: SmartModelPage<any> & { identifier: Identifier },
  ) => React.ReactNode;
  renderListPage: (
    props: SmartListPageProps & { identifier: Identifier },
  ) => React.ReactNode;
  renderObjectButton: (
    props: SmartObjectButtonProps & { identifier: Identifier },
  ) => React.ReactNode;
  renderNewButton: (
    props: SmartNewButtonProps & { identifier: Identifier },
  ) => React.ReactNode;
}

let smartBuilderAdapters: SmartBuilderAdapters = {
  renderKnowledge: () => null,
  renderTinyKnowledge: () => <>Not implemented right now</>,
  renderModelPage: ({ children }) => <>{children}</>,
  renderListPage: ({ children }) => <>{children}</>,
  renderObjectButton: () => null,
  renderNewButton: () => null,
};

export const configureSmartBuilder = (
  adapters: Partial<SmartBuilderAdapters>,
) => {
  smartBuilderAdapters = {
    ...smartBuilderAdapters,
    ...adapters,
  };
};

export const getSmartBuilderAdapters = () => smartBuilderAdapters;
