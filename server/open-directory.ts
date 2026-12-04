import { spawn } from "node:child_process";
import { stat } from "node:fs/promises";
import type { PluginHandlerContext } from "@getpaseo/plugin/server";

export async function openDirectory(
  input: { hostId: string; projectId: string },
  { paseo }: PluginHandlerContext,
) {
  const hosts = await paseo.hosts.list();
  if (hosts.self.serverId !== input.hostId)
    throw new Error("请在项目所在主机的 Paseo 中打开这个目录。");
  const projects = await paseo.projects.list();
  const project = projects.projects.find((item) => item.projectId === input.projectId);
  if (!project) throw new Error("项目已不存在，请刷新后重试。");
  const directory = project.projectRootPath;
  if (!(await stat(directory)).isDirectory()) throw new Error("项目目录不存在。");
  const command =
    process.platform === "win32"
      ? "explorer.exe"
      : process.platform === "darwin"
        ? "open"
        : "xdg-open";
  await new Promise<void>((resolve, reject) => {
    const child = spawn(command, [directory], {
      shell: false,
      // Explorer must receive SW_SHOWNORMAL so the requested folder is visible.
      windowsHide: false,
      detached: true,
      stdio: "ignore",
    });
    child.once("error", reject);
    child.once("spawn", () => {
      child.unref();
      resolve();
    });
  });
  return { opened: true as const };
}
