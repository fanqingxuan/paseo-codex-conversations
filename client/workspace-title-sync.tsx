import { useEffect, useRef } from "react";
import {
  useAgent,
  useAgents,
  useWorkspace,
  useWorkspaces,
  type AgentRef,
  type WorkspaceRef,
} from "@getpaseo/plugin/client";
import { useSidebar } from "./controller";
import { isMainConversation, workspaceConversationTitle } from "./model";

// Native workspace search reads workspace names, not the plugin's sidebar labels.
export function WorkspaceTitleSync() {
  const groups = useAgents({
    where: isMainConversation,
    groupBy: (agent) => agent.workspace.key,
  });
  const workspaces = useWorkspaces();
  return groups.map((group) => {
    const workspace = workspaces.find((item) => item.key === group.key);
    if (!workspace || group.items.length !== 1) return null;
    return <SyncTitle key={group.key} workspaceRef={workspace} agentRef={group.items[0]} />;
  });
}

function SyncTitle({ workspaceRef, agentRef }: { workspaceRef: WorkspaceRef; agentRef: AgentRef }) {
  const { values, paseo, perform } = useSidebar();
  const agent = useAgent(agentRef);
  const workspace = useWorkspace(workspaceRef);
  const queue = useRef(Promise.resolve());
  const lastRequestedTitle = useRef<string | null>(null);
  const desiredTitle = workspaceConversationTitle({
    conversationCount: 1,
    alias: values.agentNames[agentRef.key],
    title: agent?.title,
    workspaceTitle: workspace?.title,
  });
  const canSync = Boolean(workspace && agent && !workspace.archivingAt);
  useEffect(() => {
    if (!canSync || desiredTitle === null) return;
    let canceled = false;
    // Serialize writes so a previous name cannot finish after a newer rename.
    queue.current = queue.current.then(async () => {
      if (canceled || lastRequestedTitle.current === desiredTitle) return;
      // Do not fight another client's workspace rename on every metadata update.
      lastRequestedTitle.current = desiredTitle;
      try {
        await paseo.workspaces.ref(workspaceRef).setTitle(desiredTitle);
      } catch (error) {
        if (lastRequestedTitle.current === desiredTitle) lastRequestedTitle.current = null;
        if (!canceled) perform(async () => { throw error; });
      }
    });
    return () => { canceled = true; };
  }, [canSync, desiredTitle, paseo, workspaceRef, perform]);
  return null;
}
