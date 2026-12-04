import type { PaseoAgentHandle } from "@getpaseo/client";

export async function conversationMarkdown(
  title: string,
  timeline: Pick<PaseoAgentHandle["timeline"], "refetch">,
) {
  const entries = [];
  let page = await timeline.refetch({
    direction: "tail",
    limit: 200,
    projection: "projected",
    wholeTurns: true,
  });
  const epoch = page.epoch;
  for (;;) {
    if (page.error) throw new Error(page.error);
    if (page.staleCursor || page.gap || page.epoch !== epoch)
      throw new Error("会话记录已发生变化，请重新复制。");
    entries.push(...page.entries);
    if (!page.hasOlder) break;
    const cursor = page.startCursor;
    if (!cursor) throw new Error("无法读取完整会话，请重试。");
    page = await timeline.refetch({
      direction: "before",
      cursor,
      limit: 200,
      projection: "projected",
      wholeTurns: true,
    });
    if (page.hasOlder && (!page.startCursor || page.startCursor.seq >= cursor.seq))
      throw new Error("无法读取完整会话，请重试。");
  }
  const messages = entries
    .sort((left, right) => left.seqStart - right.seqStart)
    .filter((entry, index, all) => index === 0 || entry.seqStart !== all[index - 1].seqStart)
    .flatMap(({ item }) => {
      if (item.type !== "user_message" && item.type !== "assistant_message") return [];
      if (!item.text.trim()) return [];
      return [`## ${item.type === "user_message" ? "User" : "Assistant"}\n\n${item.text}`];
    });
  return [`# ${title.replace(/[\r\n]+/g, " ")}`, ...messages].join("\n\n") + "\n";
}
