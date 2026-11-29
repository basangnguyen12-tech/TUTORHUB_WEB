/* eslint-disable react-refresh/only-export-components -- This context module intentionally exports its hook and session contract. */

import {
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import {
  APIRequestError,
  getCurrentUser,
  getLoginURL,
  logout,
  rotateCSRFToken,
  type CurrentUser,
} from "@tutorhub/api-client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";
import {
  advancePrincipalGeneration,
  clearExpiredSessionCaches,
} from "./queryClient";
import { clearClientDrafts } from "./clientDrafts";
import {
  clearMediaRoomEscrow,
  clearVisualEffectsDeviceStorage,
} from "./mediaPrejoin";

export type SessionStatus =
  "loading" | "authenticated" | "unauthenticated" | "error";

interface SessionContextValue {
  currentUser: CurrentUser | null;
  error: Error | null;
  status: SessionStatus;
  signIn: (returnTo?: string) => void;
  /**
   * Finishes a first-party (native) sign-in after the server has issued the
   * HttpOnly session cookie: drops the previous principal's private caches,
   * syncs the new session's CSRF token into memory and reloads `/me`.
   */
  completeNativeSignIn: () => Promise<void>;
  /**
   * Runs after a password recovery: the server already revoked every session
   * and cleared the session/CSRF cookies. Drops private caches and reloads
   * `/me` so the app observes the signed-out state. Never signs the user in.
   */
  resetAfterPasswordRecovery: () => Promise<void>;
  /**
   * Revokes the session. An identity-provider logout URL always wins; after a
   * native logout (no URL) the browser goes to `returnTo` when it is a
   * same-origin path, otherwise to `/signed-out`.
   */
  signOut: (options?: SignOutOptions) => Promise<void>;
  refresh: () => Promise<void>;
  replaceCurrentUser: (currentUser: CurrentUser) => void;
}

export interface SignOutOptions {
  returnTo?: string;
}

const SIGNED_OUT_PATH = "/signed-out";

function hasControlCharacter(value: string) {
  for (const character of value) {
    const code = character.charCodeAt(0);
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

/** Only a same-origin SPA path may follow a native logout. */
export function nativeSignOutTarget(returnTo: string | undefined) {
  if (
    !returnTo ||
    !returnTo.startsWith("/") ||
    returnTo.startsWith("//") ||
    returnTo.includes("\\") ||
    hasControlCharacter(returnTo)
  ) {
    return SIGNED_OUT_PATH;
  }
  return returnTo;
}

export type SessionMode =
  { kind: "remote" } | { kind: "static"; currentUser: CurrentUser | null };

const SessionContext = createContext<SessionContextValue | null>(null);

function getApiBaseUrl() {
  return import.meta.env.VITE_API_BASE_URL ?? "/api";
}

function navigateToLogin(returnTo = "/app/home") {
  window.location.assign(
    getLoginURL(returnTo, {
      baseUrl: getApiBaseUrl(),
    }),
  );
}

/**
 * ROOM-CHAT-EMOJI-02: classroom chat "Recent" emoji live in localStorage under
 * `tutorhub:chat-emoji-recent:v1:<tenant>:<user>`. The prefix is owned here so
 * sign-out can clear it without pulling the classroom chat module into the
 * entry chunk.
 */
export const CHAT_EMOJI_RECENT_STORAGE_PREFIX = "tutorhub:chat-emoji-recent:";

function defaultChatEmojiStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function clearChatEmojiRecentStorage(
  storage: Storage | null = defaultChatEmojiStorage(),
) {
  if (!storage) return;
  try {
    const keys: string[] = [];
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key?.startsWith(CHAT_EMOJI_RECENT_STORAGE_PREFIX)) keys.push(key);
    }
    for (const key of keys) storage.removeItem(key);
  } catch {
    // Storage may be blocked; keys stay scoped per (tenant, user) anyway.
  }
}

/**
 * MSG-STICKER-03 (ADR-0047): the sticker picker's "Recent" row keeps at most
 * 24 catalog sticker IDs (no PII) under
 * `tutorhub:chat-sticker-recent:v1:<tenant>:<user>`; sign-out wipes them all.
 */
export const CHAT_STICKER_RECENT_STORAGE_PREFIX =
  "tutorhub:chat-sticker-recent:";

export function clearChatStickerRecentStorage(
  storage: Storage | null = defaultChatEmojiStorage(),
) {
  if (!storage) return;
  try {
    const keys: string[] = [];
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key?.startsWith(CHAT_STICKER_RECENT_STORAGE_PREFIX)) keys.push(key);
    }
    for (const key of keys) storage.removeItem(key);
  } catch {
    // Storage may be blocked; keys stay scoped per (tenant, user) anyway.
  }
}

/**
 * ROOM-TOOLS-CODE-01 (ADR-0043 §2, ADR-0029): the classroom Code tool keeps a
 * bounded 8-hour draft in localStorage under
 * `tutorhub:code-draft:v1:<tenant>:<actor>:<media space>`. The prefix is owned
 * here so sign-out wipes every draft without loading the Code tool chunk.
 */
export const CODE_DRAFT_STORAGE_PREFIX = "tutorhub:code-draft:";

export function clearCodeDraftStorage(
  storage: Storage | null = defaultChatEmojiStorage(),
) {
  if (!storage) return;
  try {
    const keys: string[] = [];
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key?.startsWith(CODE_DRAFT_STORAGE_PREFIX)) keys.push(key);
    }
    for (const key of keys) storage.removeItem(key);
  } catch {
    // Storage may be blocked; drafts stay scoped per (tenant, actor, space).
  }
}

/**
 * CLASS-CLASSIN-UI-01: pinned classes and cover choices live in localStorage
 * under `tutorhub.classroom-prefs:<tenant>:<user>`. Cleared on sign-out so a
 * shared classroom computer leaves no class IDs behind.
 */
export const CLASSROOM_PREFERENCES_STORAGE_PREFIX = "tutorhub.classroom-prefs:";

export function clearClassroomPreferencesStorage(
  storage: Storage | null = defaultChatEmojiStorage(),
) {
  if (!storage) return;
  try {
    const keys: string[] = [];
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key?.startsWith(CLASSROOM_PREFERENCES_STORAGE_PREFIX)) keys.push(key);
    }
    for (const key of keys) storage.removeItem(key);
  } catch {
    // Storage may be blocked; preferences stay scoped per (tenant, user).
  }
}

/**
 * MSG-CLASSIN-TEAMS-01: pinned conversations and folded list sections of the
 * Messages tab live in localStorage under
 * `tutorhub.conversation-prefs:<tenant>:<user>`. Cleared on sign-out so a
 * shared computer leaves no conversation IDs behind.
 */
export const CONVERSATION_PREFERENCES_STORAGE_PREFIX =
  "tutorhub.conversation-prefs:";

export function clearConversationPreferencesStorage(
  storage: Storage | null = defaultChatEmojiStorage(),
) {
  if (!storage) return;
  try {
    const keys: string[] = [];
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key?.startsWith(CONVERSATION_PREFERENCES_STORAGE_PREFIX)) {
        keys.push(key);
      }
    }
    for (const key of keys) storage.removeItem(key);
  } catch {
    // Storage may be blocked; preferences stay scoped per (tenant, user).
  }
}

/**
 * MSG-ACTIONS-ZALO-01 kept reactions, pins, stars, "deleted for me" IDs and
 * poll votes in localStorage under
 * `tutorhub:chat-thread-state:v1:<tenant>:<user>:<conversation>`. Since
 * MSG-SYNC-04 (ADR-0048 v2 §5) all of it is server state, so nothing writes
 * these keys any more: any left by an older build are swept once a session
 * is signed in and again on sign-out, and never uploaded.
 */
export const CHAT_THREAD_STATE_STORAGE_PREFIX = "tutorhub:chat-thread-state:";

export function clearChatThreadStateStorage(
  storage: Storage | null = defaultChatEmojiStorage(),
) {
  if (!storage) return;
  try {
    const keys: string[] = [];
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key?.startsWith(CHAT_THREAD_STATE_STORAGE_PREFIX)) keys.push(key);
    }
    for (const key of keys) storage.removeItem(key);
  } catch {
    // Storage may be blocked; keys stay scoped per (tenant, user) anyway.
  }
}

/**
 * ROOM-TOOLS-FILES-01B (ADR-0045 §3): in-memory private data owned by lazily
 * loaded tools (the classroom Documents tool keeps PDF bytes in RAM only).
 * A tool registers a wipe callback here, so sign-out releases that memory
 * without this module importing the tool.
 */
const privateSessionMemoryCleanups = new Set<() => void>();

export function registerPrivateSessionMemoryCleanup(
  cleanup: () => void,
): () => void {
  privateSessionMemoryCleanups.add(cleanup);
  return () => {
    privateSessionMemoryCleanups.delete(cleanup);
  };
}

/**
 * MSG-SYNC-04: sweeps legacy chat thread keys once per signed-in principal
 * (a light storage scan; nothing is read back or uploaded).
 */
function useLegacyChatThreadStateSweep(principalID: string | null) {
  useEffect(() => {
    if (principalID) clearChatThreadStateStorage();
  }, [principalID]);
}

function clearPrivateSessionMemory() {
  for (const cleanup of [...privateSessionMemoryCleanups]) {
    try {
      cleanup();
    } catch {
      // A failing tool must not keep other private data alive.
    }
  }
}

export async function clearPrivateSessionCache(queryClient: QueryClient) {
  advancePrincipalGeneration(queryClient);
  clearPrivateSessionMemory();
  clearClientDrafts();
  clearMediaRoomEscrow();
  clearChatEmojiRecentStorage();
  clearChatStickerRecentStorage();
  clearCodeDraftStorage();
  clearClassroomPreferencesStorage();
  clearConversationPreferencesStorage();
  clearChatThreadStateStorage();
  // ADR-0041: personal backgrounds (IndexedDB) and the effect preference are
  // device-local and scoped per (tenant, user); none of it outlives sign-out.
  await Promise.all([
    clearVisualEffectsDeviceStorage(),
    queryClient.cancelQueries(),
  ]);
  queryClient.clear();
}

export function SessionProvider({
  children,
  mode = { kind: "remote" },
}: PropsWithChildren<{ mode?: SessionMode }>) {
  if (mode.kind === "static") {
    return (
      <StaticSessionProvider initialCurrentUser={mode.currentUser}>
        {children}
      </StaticSessionProvider>
    );
  }

  return <RemoteSessionProvider>{children}</RemoteSessionProvider>;
}

function StaticSessionProvider({
  children,
  initialCurrentUser,
}: PropsWithChildren<{ initialCurrentUser: CurrentUser | null }>) {
  const [currentUser, setCurrentUser] = useState(initialCurrentUser);
  useLegacyChatThreadStateSweep(currentUser?.user.id ?? null);
  const replaceCurrentUser = useCallback((nextCurrentUser: CurrentUser) => {
    clearMediaRoomEscrow();
    setCurrentUser(nextCurrentUser);
  }, []);
  const value = useMemo<SessionContextValue>(
    () => ({
      currentUser,
      error: null,
      status: currentUser ? "authenticated" : "unauthenticated",
      signIn: navigateToLogin,
      completeNativeSignIn: async () => undefined,
      resetAfterPasswordRecovery: async () => clearMediaRoomEscrow(),
      signOut: async () => clearMediaRoomEscrow(),
      refresh: async () => undefined,
      replaceCurrentUser,
    }),
    [currentUser, replaceCurrentUser],
  );

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}

function RemoteSessionProvider({ children }: PropsWithChildren) {
  const queryClient = useQueryClient();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<Error | null>(null);
  const sessionQuery = useQuery({
    queryKey: ["auth", "me"],
    queryFn: ({ signal }) =>
      getCurrentUser({ baseUrl: getApiBaseUrl(), signal }),
    retry: (failureCount, error) =>
      failureCount < 1 &&
      !(
        error instanceof APIRequestError &&
        [401, 403, 503].includes(error.status)
      ),
    staleTime: 30_000,
  });

  const signOut = useCallback(
    async (options?: SignOutOptions) => {
      setIsSigningOut(true);
      setSignOutError(null);
      try {
        const csrf = await rotateCSRFToken({ baseUrl: getApiBaseUrl() });
        const result = await logout(csrf.csrf_token, {
          baseUrl: getApiBaseUrl(),
        });
        await clearPrivateSessionCache(queryClient);
        window.location.assign(
          result.logout_url ?? nativeSignOutTarget(options?.returnTo),
        );
      } catch (error) {
        setSignOutError(
          error instanceof Error
            ? error
            : new Error("The sign-out request could not be completed."),
        );
      } finally {
        setIsSigningOut(false);
      }
    },
    [queryClient],
  );

  const refresh = useCallback(async () => {
    const result = await sessionQuery.refetch();
    if (result.error) {
      throw result.error;
    }
  }, [sessionQuery]);

  const replaceCurrentUser = useCallback(
    (currentUser: CurrentUser) => {
      clearMediaRoomEscrow();
      queryClient.setQueryData(["auth", "me"], currentUser);
    },
    [queryClient],
  );

  const completeNativeSignIn = useCallback(async () => {
    // The previous principal (if any) must not leak into the new session.
    await clearPrivateSessionCache(queryClient);
    // Native sign-in issues a fresh CSRF cookie; keep the in-memory copy in sync.
    await rotateCSRFToken({ baseUrl: getApiBaseUrl() });
    await refresh();
  }, [queryClient, refresh]);

  const resetAfterPasswordRecovery = useCallback(async () => {
    await clearPrivateSessionCache(queryClient);
    // Expected to settle as 401 (unauthenticated); refetch() never throws.
    await sessionQuery.refetch();
  }, [queryClient, sessionQuery]);

  const value = useMemo<SessionContextValue>(() => {
    const actions = {
      signIn: navigateToLogin,
      completeNativeSignIn,
      resetAfterPasswordRecovery,
      signOut,
      refresh,
      replaceCurrentUser,
    };
    if (isSigningOut || sessionQuery.isPending) {
      return {
        ...actions,
        currentUser: sessionQuery.data ?? null,
        error: null,
        status: "loading",
      };
    }
    if (signOutError) {
      return {
        ...actions,
        currentUser: sessionQuery.data ?? null,
        error: signOutError,
        status: "error",
      };
    }
    if (sessionQuery.isSuccess) {
      return {
        ...actions,
        currentUser: sessionQuery.data,
        error: null,
        status: "authenticated",
      };
    }
    if (
      sessionQuery.error instanceof APIRequestError &&
      sessionQuery.error.status === 401
    ) {
      return {
        ...actions,
        currentUser: null,
        error: null,
        status: "unauthenticated",
      };
    }
    return {
      ...actions,
      currentUser: null,
      error:
        sessionQuery.error instanceof Error
          ? sessionQuery.error
          : new Error("Authentication status is unavailable."),
      status: "error",
    };
  }, [
    isSigningOut,
    sessionQuery.data,
    sessionQuery.error,
    sessionQuery.isPending,
    sessionQuery.isSuccess,
    signOutError,
    completeNativeSignIn,
    resetAfterPasswordRecovery,
    signOut,
    refresh,
    replaceCurrentUser,
  ]);

  useEffect(() => {
    if (sessionQuery.isError) {
      clearExpiredSessionCaches(queryClient);
    }
  }, [queryClient, sessionQuery.isError]);

  // ROOM-TOOLS-CODE-01 (ADR-0043 §2): a lost session (/me 401) wipes Code
  // drafts like sign-out does; transient failures (network, 503) keep them.
  const sessionLost =
    sessionQuery.error instanceof APIRequestError &&
    sessionQuery.error.status === 401;
  useEffect(() => {
    if (sessionLost) clearCodeDraftStorage();
  }, [sessionLost]);
  useLegacyChatThreadStateSweep(
    sessionQuery.isSuccess ? (sessionQuery.data?.user.id ?? null) : null,
  );

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}

export function useSession() {
  const context = useContext(SessionContext);
  if (!context) {
    throw new Error("useSession must be used inside SessionProvider.");
  }
  return context;
}

/**
 * Like `useSession`, but returns `null` outside a `SessionProvider` (isolated
 * fixtures and harnesses) instead of throwing.
 */
export function useOptionalSession() {
  return useContext(SessionContext);
}
