import type { Service } from "@/core/connection/arkitekt/types";
import { Action, ActionParams } from "@/core/smart/localactions/LocalActionProvider";
import { ApolloClient, NormalizedCache } from "@apollo/client";
import { X } from "lucide-react";
import { DeleteAnchorDocument, GetMessageAnchorsDocument } from "../api/graphql";
import { asKuvertError } from "../errors";

const ANCHOR = "@kuvert/anchor";

export const ANCHOR_ACTIONS: Record<string, Action> = {
  "kuvert-remove-anchor": {
    title: "Remove mark",
    description: "Take the mark off this span of the mail; the app that set it may set it again",
    icon: X,
    conditions: [{ type: "identifier", identifier: ANCHOR }, { type: "nopartner" }],
    execute: async ({ services, state, onProgress }: ActionParams) => {
      const client = (services.kuvert as unknown as Service | undefined)?.client as
        | ApolloClient<NormalizedCache>
        | undefined;
      if (!client) throw new Error("Mail service not available");
      const ids = state.left.filter((s) => s.identifier === ANCHOR && s.id).map((s) => String(s.id));
      try {
        for (const id of ids) {
          await client.mutate({ mutation: DeleteAnchorDocument, variables: { id }, refetchQueries: [GetMessageAnchorsDocument] });
        }
      } catch (e) {
        throw asKuvertError(e);
      }
      onProgress(100);
    },
  },
};
