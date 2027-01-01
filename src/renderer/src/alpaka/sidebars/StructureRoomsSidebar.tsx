import { ErrorNote } from "@/core/ui/error-note";
import { Button } from "@/core/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/core/ui/dropdown-menu";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyTitle,
} from "@/core/ui/empty";
import { RekuestGuard } from "@/rekuest/api/hooks";
import { Identifier, Object } from "@/core/types";
import { Check, Menu, Plus } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  StructureInput,
  useCreateRoomMutation,
  useGetRoomQuery,
  useRecentRoomsQuery,
  WatchMessagesDocument,
  WatchMessagesSubscription,
  WatchMessagesSubscriptionVariables,
} from "../api/graphql";
import { Chat } from "@/alpaka/chat/chat";
import { RoomHistoryProvider } from "@/alpaka/chat/roomHistory";
import { toStructureInput } from "../roomTalkingAbout";

export type StructureRoomsSidebarProps = {
  identifier: Identifier;
  object: Object;
};

/** The choice that stands for "a new chat": no room until its first message. */
const NEW_CHAT = "new";

const buildSidebarStorageKey = (identifier: Identifier, object: Object) =>
  `alpaka-structure-rooms:${identifier}:${object.id}`;

const StructureRoomView = ({
  roomId,
  startedHere,
  ensureRoom,
  onRoomOpened,
  talkingAbout,
}: {
  /** The room shown; null for a new chat that has none yet. */
  roomId: string | null;
  /** The room is the one this view's new chat just opened: the chat keeps
   *  going while the room loads, instead of a loading line over it. */
  startedHere: boolean;
  ensureRoom: () => Promise<string>;
  onRoomOpened: (roomId: string) => void;
  talkingAbout: StructureInput;
}) => {
  const { data, loading, error, subscribeToMore } = useGetRoomQuery({
    variables: {
      id: roomId ?? "",
    },
    skip: !roomId,
  });
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkScreenWidth = () => {
      setIsMobile(window.innerWidth <= 768);
    };

    checkScreenWidth();
    window.addEventListener("resize", checkScreenWidth);

    return () => {
      window.removeEventListener("resize", checkScreenWidth);
    };
  }, []);

  useEffect(() => {
    if (!roomId) return undefined;
    return subscribeToMore<
      WatchMessagesSubscription,
      WatchMessagesSubscriptionVariables
    >({
      document: WatchMessagesDocument,
      variables: {
        room: roomId,
        agentId: "default",
      },
      updateQuery: (prev, options) => {
        const nextMessage = options.subscriptionData.data.room.message;

        if (!nextMessage) {
          return prev;
        }

        if (prev.room.messages.some((message) => message.id === nextMessage.id)) {
          return prev;
        }

        return {
          room: {
            ...prev.room,
            messages: prev.room.messages.concat([nextMessage]),
            messageCount: prev.room.messageCount + 1,
          },
        };
      },
    });
  }, [roomId, subscribeToMore]);

  const room = data?.room ?? null;

  if (roomId && !room && !startedHere) {
    if (error) {
      return <ErrorNote error={error} title="Couldn't open the chat" className="m-3" />;
    }
    return (
      <div className="p-3 text-xs text-muted-foreground">
        {loading ? "Loading room…" : "Room unavailable."}
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-lg ">
      {/* `Chat` talks to rekuest (and kabinet) for its action picker, so it
          must not mount at all without that service — guarded from out here,
          before its hooks can fire. */}
      <RekuestGuard
        fallback={
          <div className="p-3 text-xs text-muted-foreground">
            Chat needs the rekuest service.
          </div>
        }
      >
        {/* Always the same tree, room or not: a new chat that opens its room
            on the first send must not remount (its pending row and replyer
            task live in `Chat`). */}
        <RoomHistoryProvider
          room={room ?? { id: roomId ?? "", messageCount: 0, messages: [] }}
        >
          <Chat
            isMobile={isMobile}
            room={room}
            ensureRoom={ensureRoom}
            onRoomOpened={onRoomOpened}
            talkingAbout={[talkingAbout]}
          />
        </RoomHistoryProvider>
      </RekuestGuard>
    </div>
  );
};

const STRUCTURE_ROOMS_SIDEBAR_KEY = "structure-rooms-sidebar-accordion";

export const StructureRoomsSidebar = ({
  identifier,
  object,
}: StructureRoomsSidebarProps) => {
  const storageKey = `${STRUCTURE_ROOMS_SIDEBAR_KEY}:${buildSidebarStorageKey(identifier, object)}`;
  // Alpaka addresses foreign objects by a numeric id. A structure whose id
  // isn't one cannot be talked about, and asking anyway would have the server
  // reject the whole query.
  const talkingAbout = toStructureInput({ identifier, id: object.id });
  // Newest activity first, ordered by the server.
  const { data, loading, error, refetch } = useRecentRoomsQuery({
    skip: !talkingAbout,
    variables: {
      filter: {
        talkingAbout: talkingAbout ?? undefined,
      },
      pagination: {
        limit: 20,
      },
    },
  });
  // The user's own newest: what the tab opens on.
  const own = useRecentRoomsQuery({
    skip: !talkingAbout,
    variables: {
      filter: { talkingAbout: talkingAbout ?? undefined, mine: true },
      pagination: { limit: 1 },
    },
  });
  const [createRoom] = useCreateRoomMutation();
  // A room id, NEW_CHAT, or "" (nothing chosen: the default applies).
  const [activeRoomId, setActiveRoomId] = useState<string>(() => {
    const saved = localStorage.getItem(storageKey);
    return saved || "";
  });

  useEffect(() => {
    if (activeRoomId && activeRoomId !== NEW_CHAT) {
      localStorage.setItem(storageKey, activeRoomId);
    }
  }, [activeRoomId, storageKey]);

  // A room picked or opened during THIS session is trusted as-is; only an id
  // restored from localStorage is validated against the list, which is what
  // that check is for (the room may have been deleted since). A freshly
  // created room can lag its own filtered query by a beat, and validating it
  // would drop the user back into an older chat.
  const pickedThisSession = useRef(false);
  const selectRoom = useCallback((roomId: string) => {
    pickedThisSession.current = true;
    setActiveRoomId(roomId);
  }, []);

  const rooms = data?.rooms ?? [];

  // The room shown, or null: a new chat, ready to write in, that opens its
  // room with the first message. Unpicked, the user's own newest conversation
  // about this; none yet, a new chat. Those of others are in the menu.
  const resolvedActiveRoomId = (() => {
    if (activeRoomId === NEW_CHAT) return null;
    const fallback = own.data?.rooms[0]?.id ?? null;

    if (!activeRoomId) return fallback;
    if (pickedThisSession.current) return activeRoomId;

    return rooms.some((room) => room.id === activeRoomId)
      ? activeRoomId
      : fallback;
  })();

  // Each new chat is its own `Chat`; the room it opens keeps that one.
  const [draftGeneration, setDraftGeneration] = useState(0);
  const draftKey = `new:${draftGeneration}`;
  const [startedHere, setStartedHere] = useState<{ roomId: string; key: string } | null>(
    null,
  );
  // One room per new chat, however fast the messages come.
  const opening = useRef<Promise<string> | null>(null);
  // The new chat each opened room belongs to, so it stays that chat.
  const openedBy = useRef(new Map<string, string>());

  const ensureRoom = useCallback((): Promise<string> => {
    if (!talkingAbout) {
      return Promise.reject(new Error("Alpaka cannot hold a conversation about this object."));
    }
    if (opening.current) return opening.current;

    const key = draftKey;
    const pending = createRoom({
      variables: {
        input: {
          title: `Chat about ${identifier}`,
          description: `Talking about ${object.id}`,
          talkingAbout: [talkingAbout],
        },
      },
    }).then((result) => {
      const roomId = result.data?.createRoom.id;
      if (!roomId) throw new Error("The server opened no room.");
      openedBy.current.set(roomId, key);
      return roomId;
    });
    opening.current = pending;
    // A failed open is tried again with the next message.
    pending.catch(() => {
      if (opening.current === pending) opening.current = null;
    });
    return pending;
  }, [createRoom, draftKey, identifier, object.id, talkingAbout]);

  // The chat moves into its room once the first message is in it, so the
  // room is read (and watched) with that message already there.
  const enterOpenedRoom = useCallback(
    (roomId: string) => {
      setStartedHere({ roomId, key: openedBy.current.get(roomId) ?? draftKey });
      selectRoom(roomId);
      void refetch();
    },
    [draftKey, refetch, selectRoom],
  );

  const startNewChat = useCallback(() => {
    opening.current = null;
    setDraftGeneration((generation) => generation + 1);
    selectRoom(NEW_CHAT);
  }, [selectRoom]);

  if (!talkingAbout) {
    return (
      <Empty>
        <EmptyTitle>Not chattable</EmptyTitle>
        <EmptyDescription>
          Alpaka cannot hold a conversation about this object.
        </EmptyDescription>
      </Empty>
    );
  }

  if (error) {
    return (
      <Empty>
        <EmptyTitle>Error loading rooms</EmptyTitle>
        <EmptyDescription>
          There was an error loading the conversations about this structure.
        </EmptyDescription>
        <EmptyContent>
          <ErrorNote error={error} />
        </EmptyContent>
      </Empty>
    );
  }

  // Until the list is in, whether there is a room of the user's to open on
  // is not known yet.
  if ((loading && !data) || (own.loading && !own.data)) {
    return <div className="p-3 text-xs text-muted-foreground">Loading chats…</div>;
  }

  const chatKey =
    resolvedActiveRoomId === null
      ? draftKey
      : startedHere?.roomId === resolvedActiveRoomId
        ? startedHere.key
        : resolvedActiveRoomId;

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <div className="flex shrink-0 items-center gap-2 border-b p-2">
        {rooms.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0">
                <Menu className="h-4 w-4" />
                <span className="sr-only">Switch chat</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-w-72">
              <DropdownMenuLabel>Chats about this</DropdownMenuLabel>
              {rooms.map((room) => (
                <DropdownMenuItem key={room.id} onSelect={() => selectRoom(room.id)}>
                  <Check
                    className={
                      room.id === resolvedActiveRoomId
                        ? "h-4 w-4 shrink-0"
                        : "h-4 w-4 shrink-0 opacity-0"
                    }
                  />
                  <span className="truncate">{room.title}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {resolvedActiveRoomId === null ? (
          <span className="px-1 text-xs text-muted-foreground">New chat</span>
        ) : (
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto gap-1.5 text-muted-foreground hover:text-foreground"
            onClick={startNewChat}
          >
            <Plus className="h-4 w-4" />
            New chat
          </Button>
        )}
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <StructureRoomView
          key={chatKey}
          roomId={resolvedActiveRoomId}
          startedHere={startedHere?.roomId === resolvedActiveRoomId}
          ensureRoom={ensureRoom}
          onRoomOpened={enterOpenedRoom}
          talkingAbout={talkingAbout}
        />
      </div>
    </div>
  );
};

export default StructureRoomsSidebar;
