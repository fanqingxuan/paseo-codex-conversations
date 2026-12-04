import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const layoutSchema = z.object({
  collapsed: z.array(z.string()).default([]),
  expanded: z.array(z.string()).default([]),
  projectOrder: z.array(z.string()).default([]),
  pinnedProjects: z.array(z.string()).default([]),
  pinnedAgents: z.array(z.string()).default([]),
  unreadAgents: z.array(z.string()).default([]),
  hiddenProjects: z.array(z.string()).default([]),
  projectNames: z.record(z.string(), z.string()).default({}),
  agentNames: z.record(z.string(), z.string()).default({}),
  agentProjects: z.record(z.string(), z.string()).default({}),
  agentSections: z.record(z.string(), z.string()).default({}),
  sections: z.array(z.object({ id: z.string(), name: z.string() })).default([]),
  projectSections: z.record(z.string(), z.string()).default({}),
});

export type LayoutValues = z.infer<typeof layoutSchema>;

export const preferences = defineSettings({
  id: "sidebar-layout",
  scope: "device",
  version: 1,
  schema: layoutSchema,
});
