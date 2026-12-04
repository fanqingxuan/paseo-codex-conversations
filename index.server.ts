import type { PluginServerContext } from "@getpaseo/plugin/server";
import { openProjectDirectory } from "./shared/open-directory";
import { openDirectory } from "./server/open-directory";

export default function contribute(server: PluginServerContext) {
  server.handle(openProjectDirectory, openDirectory);
  return () => {};
}
