import type { PluginAgentSnapshot } from "@getpaseo/plugin";
import type { Group, WorkspaceRef } from "@getpaseo/plugin/client";

export const INITIAL_CONVERSATIONS = 5;

// Agent activity changes on every streamed reply. Only a user prompt or a new
// conversation should move a row, even when several agents run at once.
export function createConversationOrder(promptGroups: readonly Group<WorkspaceRef>[]) {
  const prompts = new Map<string, number>();
  for (const group of promptGroups) {
    const time = Date.parse(group.key);
    if (!Number.isFinite(time)) continue;
    for (const workspace of group.items) prompts.set(workspace.key, time);
  }

  return (a: PluginAgentSnapshot, b: PluginAgentSnapshot) => {
    const createdA = Date.parse(a.createdAt) || 0;
    const createdB = Date.parse(b.createdAt) || 0;
    const timeA = Math.max(createdA, prompts.get(a.workspace.key) ?? 0);
    const timeB = Math.max(createdB, prompts.get(b.workspace.key) ?? 0);
    return timeB - timeA || createdB - createdA || a.ref.key.localeCompare(b.ref.key);
  };
}

export function workspaceConversationTitle(input: {
  conversationCount: number;
  alias?: string;
  title?: string | null;
  workspaceTitle?: string | null;
}) {
  if (input.conversationCount !== 1) return null;
  const title = (input.alias || input.title || "").trim();
  return title && title !== input.workspaceTitle ? title : null;
}

export function conversationLink(reference: { hostId: string; id: string }) {
  return `paseo://h/${encodeURIComponent(reference.hostId)}/agent/${encodeURIComponent(reference.id)}`;
}

export function orderedProjects<T extends { key: string }>(
  projects: readonly T[],
  order: readonly string[],
) {
  const priority = new Map(order.map((key, index) => [key, index]));
  return [...projects].sort(
    (left, right) =>
      (priority.get(left.key) ?? order.length) - (priority.get(right.key) ?? order.length),
  );
}

export function moveProject(
  order: readonly string[],
  keys: readonly string[],
  moving: string,
  target: string,
) {
  if (moving === target || !keys.includes(moving) || !keys.includes(target)) return [...order];
  const next = Array.from(new Set([...order, ...keys])).filter((key) => key !== moving);
  next.splice(next.indexOf(target), 0, moving);
  return next;
}

export function toggleKey(keys: readonly string[], key: string) {
  return keys.includes(key) ? keys.filter((item) => item !== key) : [...keys, key];
}

export function setAlias(names: Record<string, string>, key: string, value: string) {
  const result = { ...names };
  const name = value.trim();
  if (name) result[key] = name;
  else delete result[key];
  return result;
}

export function conversationIndicator(
  agent: Pick<
    PluginAgentSnapshot,
    "status" | "attentionReason" | "requiresAttention" | "backgroundWork"
  >,
  selected: boolean,
) {
  if (agent.status === "error" || agent.attentionReason === "error") return "error";
  if (agent.attentionReason === "permission" || agent.status === "initializing") return "waiting";
  if (agent.status === "running" || agent.backgroundWork.count > 0) return "running";
  if (agent.requiresAttention && !selected) return "unread";
  return "none";
}

export function canArchive(
  agent: Pick<PluginAgentSnapshot, "status" | "attentionReason" | "backgroundWork">,
) {
  return (
    agent.status !== "running" &&
    agent.status !== "initializing" &&
    agent.attentionReason !== "permission" &&
    agent.backgroundWork.count === 0
  );
}

export function menuPosition(
  x: number,
  y: number,
  width: number,
  height: number,
  menuHeight: number,
  menuWidth = 182,
) {
  return {
    left: Math.max(8, Math.min(x - 8, width - menuWidth - 8)),
    top: Math.max(8, Math.min(y + 14, height - menuHeight - 8)),
  };
}

export function isMainConversation(
  agent: Pick<PluginAgentSnapshot, "background" | "parentAgent" | "parentAgentId">,
) {
  return !agent.background && !agent.parentAgent && !agent.parentAgentId;
}

export function compactTime(timestamp: string, now: number) {
  const at = Date.parse(timestamp);
  if (!Number.isFinite(at)) return "";
  const minutes = Math.max(0, Math.floor((now - at) / 60_000));
  if (minutes < 1) return "刚刚";
  if (minutes < 60) return `${minutes}分`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}小时`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}天`;
  const date = new Date(at);
  return `${date.getMonth() + 1}/${date.getDate()}`;
}
