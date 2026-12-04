import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const openProjectDirectory = defineRpc({
  name: "project.open-directory",
  input: z.object({ hostId: z.string().min(1), projectId: z.string().min(1) }),
  output: z.object({ opened: z.literal(true) }),
});
