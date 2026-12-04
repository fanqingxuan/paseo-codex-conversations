import type { AgentRef } from "@getpaseo/plugin/client";

interface ArchiveHandle {
  refresh(): Promise<unknown>;
  current(): {
    status: string;
    archivedAt?: unknown;
    pendingPermissions?: readonly unknown[];
    backgroundWork?: { count: number } | null;
  } | null;
  archive(): Promise<unknown>;
}

export async function archiveConversations(
  references: readonly AgentRef[],
  handle: (reference: AgentRef) => ArchiveHandle,
) {
  const result = { archived: 0, skipped: 0, failed: [] as { key: string; message: string }[] };
  for (const reference of references) {
    try {
      const agent = handle(reference);
      await agent.refresh();
      const current = agent.current();
      if (!current) throw new Error("SIDEBAR_CONVERSATION_UNAVAILABLE");
      if (
        current.archivedAt ||
        current.status === "running" ||
        current.status === "initializing" ||
        current.pendingPermissions?.length ||
        (current.backgroundWork?.count ?? 0) > 0
      ) {
        result.skipped++;
        continue;
      }
      await agent.archive();
      result.archived++;
    } catch (error) {
      result.failed.push({
        key: reference.key,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return result;
}
