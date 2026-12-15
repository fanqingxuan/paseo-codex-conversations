import assert from "node:assert/strict";
import { test } from "node:test";
import childProcess from "node:child_process";
import { EventEmitter } from "node:events";
import { syncBuiltinESMExports } from "node:module";
import { fileURLToPath } from "node:url";
import { compactTime, createConversationOrder, isMainConversation } from "./model.ts";
import { canArchive, conversationIndicator, menuPosition, setAlias, toggleKey } from "./model.ts";
import { archiveConversations } from "./archive.ts";
import { openDirectory } from "../server/open-directory.ts";
import { orderedProjects, moveProject } from "./model.ts";
import { conversationLink } from "./model.ts";
import { conversationMarkdown } from "./copy.ts";
import { en, zhCN, localizeError } from "../shared/translations.ts";
import { workspaceConversationTitle } from "./model.ts";

const time = (minute) => new Date(Date.UTC(2026, 11, 15, 9, minute)).toISOString();
const conversation = (key, minute, workspace = key) => ({
  ref: { key },
  workspace: { key: workspace },
  createdAt: time(minute),
  status: "running",
});

test("interleaved replies leave running conversations in prompt order until the next prompt", () => {
  const a = conversation("a", 1);
  const b = conversation("b", 2);
  const order = (lastB) => createConversationOrder([
    { key: time(4), items: [a.workspace] },
    { key: time(lastB), items: [b.workspace] },
  ]);
  const compare = order(3);
  for (let minute = 5; minute < 15; minute++) {
    const active = minute % 2 ? b : a;
    active.lastActivityAt = active.updatedAt = time(minute);
    assert.deepEqual([b, a].sort(compare), [a, b]);
  }
  b.status = "idle";
  assert.deepEqual([b, a].sort(compare), [a, b]);
  assert.deepEqual([a, b].sort(order(15)), [b, a]);
});

test("new conversations use creation time and shared prompt times have stable ties", () => {
  const a = conversation("a", 1, "shared");
  const b = conversation("b", 1, "shared");
  const c = conversation("c", 2, "shared");
  const d = conversation("d", 4);
  const e = conversation("e", 5);
  const compare = createConversationOrder([
    { key: time(3), items: [a.workspace, d.workspace] },
    { key: "", items: [e.workspace] },
  ]);
  assert.deepEqual([b, c, a, d, e].sort(compare), [e, d, c, a, b]);
  assert.deepEqual([e, d, a, b, c].sort(compare), [e, d, c, a, b]);
});

test("native workspace search names follow the sidebar's single conversation title", () => {
  const input = { conversationCount: 1, title: "nihao", workspaceTitle: "Acknowledge nihao greeting" };
  assert.equal(workspaceConversationTitle(input), "nihao");
  assert.equal(workspaceConversationTitle({ ...input, alias: "采购问题" }), "采购问题");
  assert.equal(workspaceConversationTitle({ ...input, alias: "" }), "nihao");
  assert.equal(workspaceConversationTitle({ ...input, workspaceTitle: "nihao" }), null);
  assert.equal(workspaceConversationTitle({ ...input, title: null }), null);
  assert.equal(workspaceConversationTitle({ ...input, title: "   " }), null);
  assert.equal(workspaceConversationTitle({ ...input, conversationCount: 0 }), null);
  assert.equal(workspaceConversationTitle({ ...input, conversationCount: 2 }), null);
});

test("both interface languages cover the same messages and interpolation values", () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(zhCN).sort());
  const placeholders = (text) => [...text.matchAll(/{{(\w+)}}/g)].map((match) => match[1]).sort();
  for (const key of Object.keys(en))
    assert.deepEqual(placeholders(en[key]), placeholders(zhCN[key]), key);
  assert.equal(en.copyDirectory, "Copy working directory");
  assert.equal(zhCN.copyDirectory, "复制工作目录");
  assert.equal(
    localizeError(new Error("RPC failed: SIDEBAR_PROJECT_MISSING"), "zh-CN"),
    zhCN.errorProjectMissing,
  );
  assert.equal(localizeError(new Error("SIDEBAR_PROJECT_MISSING"), "en"), en.errorProjectMissing);
  assert.equal(localizeError(new Error("SIDEBAR_HISTORY_CHANGED"), "fr"), en.errorHistoryChanged);
  assert.equal(localizeError(new Error("Original host error"), "zh-CN"), "Original host error");
});

test("Markdown copy localizes role headings without translating conversation content", async () => {
  const result = await conversationMarkdown(
    "Original title",
    {
      refetch: async () => ({
        epoch: "e",
        hasOlder: false,
        entries: [{ seqStart: 1, item: { type: "user_message", text: "Original content" } }],
      }),
    },
    { user: zhCN.roleUser, assistant: zhCN.roleAssistant },
  );
  assert.equal(result, "# Original title\n\n## 用户\n\nOriginal content\n");
});

test("Markdown copy exports older pages in order and preserves message Markdown", async () => {
  const entry = (seqStart, type, text) => ({ seqStart, seqEnd: seqStart, item: { type, text } });
  const calls = [];
  const pages = [
    {
      epoch: "e",
      entries: [
        entry(3, "reasoning", "private thought"),
        entry(4, "assistant_message", "```js\nconst a = 1;\n```"),
      ],
      hasOlder: true,
      startCursor: { epoch: "e", seq: 3 },
    },
    {
      epoch: "e",
      entries: [
        entry(1, "user_message", "请说明 **原因**"),
        entry(2, "assistant_message", "之前的回复"),
      ],
      hasOlder: false,
      startCursor: { epoch: "e", seq: 1 },
    },
  ];
  const result = await conversationMarkdown("标题\n第二行", {
    refetch: async (options) => {
      calls.push(options);
      return pages.shift();
    },
  });
  assert.equal(
    result,
    "# 标题 第二行\n\n## User\n\n请说明 **原因**\n\n## Assistant\n\n之前的回复\n\n## Assistant\n\n```js\nconst a = 1;\n```\n",
  );
  assert.equal(calls[0].direction, "tail");
  assert.equal(calls[1].direction, "before");
  assert.deepEqual(calls[1].cursor, { epoch: "e", seq: 3 });
});

test("Markdown copy rejects changed history and non-advancing cursors instead of copying partial text", async () => {
  const head = { epoch: "e", entries: [], hasOlder: true, startCursor: { epoch: "e", seq: 3 } };
  for (const next of [
    { ...head, epoch: "new" },
    { ...head, staleCursor: true },
    { ...head, gap: true },
    head,
  ]) {
    let call = 0;
    await assert.rejects(
      conversationMarkdown("title", { refetch: async () => (call++ === 0 ? head : next) }),
    );
  }
  await assert.rejects(
    conversationMarkdown("title", { refetch: async () => ({ ...head, error: "读取失败" }) }),
    /读取失败/,
  );
});

test("shared links encode both host and conversation identity without credentials", () => {
  assert.equal(
    conversationLink({ hostId: "server/main", id: "agent 123" }),
    "paseo://h/server%2Fmain/agent/agent%20123",
  );
});

test("drag ordering preserves projects outside the visible group", () => {
  const projects = [{ key: "a" }, { key: "b" }, { key: "c" }];
  assert.deepEqual(moveProject(["hidden", "a", "b", "c"], ["a", "b", "c"], "c", "a"), [
    "hidden",
    "c",
    "a",
    "b",
  ]);
  assert.deepEqual(
    orderedProjects(projects, ["c", "a"]).map((item) => item.key),
    ["c", "a", "b"],
  );
  assert.deepEqual(moveProject(["a", "b"], ["a", "b"], "unknown", "a"), ["a", "b"]);
});

test("only top-level conversations appear", () => {
  assert.equal(
    isMainConversation({ background: false, parentAgent: null, parentAgentId: null }),
    true,
  );
  assert.equal(
    isMainConversation({ background: true, parentAgent: null, parentAgentId: null }),
    false,
  );
  assert.equal(
    isMainConversation({
      background: false,
      parentAgent: { key: "host:parent" },
      parentAgentId: null,
    }),
    false,
  );
  assert.equal(
    isMainConversation({ background: false, parentAgent: null, parentAgentId: "parent" }),
    false,
  );
});

test("project layout choices retain cross-host identities", () => {
  assert.deepEqual(toggleKey(["host-a:project"], "host-b:project"), [
    "host-a:project",
    "host-b:project",
  ]);
  assert.deepEqual(toggleKey(["host-a:project", "host-b:project"], "host-a:project"), [
    "host-b:project",
  ]);
  assert.deepEqual(setAlias({ existing: "原名称" }, "project", "  自定义名称  "), {
    existing: "原名称",
    project: "自定义名称",
  });
  assert.deepEqual(setAlias({ existing: "原名称", project: "自定义名称" }, "project", "  "), {
    existing: "原名称",
  });
});

test("right-hand status icons distinguish unread, waiting, running and errors", () => {
  const agent = {
    status: "idle",
    attentionReason: "finished",
    requiresAttention: true,
    backgroundWork: { count: 0 },
  };
  assert.equal(conversationIndicator(agent, false), "unread");
  assert.equal(conversationIndicator(agent, true), "none");
  assert.equal(conversationIndicator({ ...agent, status: "running" }, false), "running");
  assert.equal(
    conversationIndicator({ ...agent, attentionReason: "permission" }, false),
    "waiting",
  );
  assert.equal(conversationIndicator({ ...agent, status: "error" }, false), "error");
  assert.equal(canArchive({ ...agent, status: "running" }), false);
  assert.equal(canArchive({ ...agent, attentionReason: "permission" }), false);
  assert.equal(canArchive({ ...agent, backgroundWork: { count: 1 } }), false);
  assert.equal(canArchive(agent), true);
});

test("menus stay inside the window at the right and bottom edges", () => {
  assert.deepEqual(menuPosition(500, 600, 600, 650, 250), { left: 410, top: 392 });
  assert.deepEqual(menuPosition(2, 2, 600, 650, 250), { left: 8, top: 16 });
  assert.deepEqual(menuPosition(500, 600, 600, 650, 250, 238), { left: 354, top: 392 });
});

test("bulk archive rechecks live state and reports partial failures", async () => {
  const calls = [];
  const references = ["done", "running", "permission", "background", "archived", "failed"].map(
    (id) => ({ kind: "agent", hostId: "local", id, key: `local:${id}` }),
  );
  const result = await archiveConversations(references, (reference) => ({
    async refresh() {
      calls.push(`refresh:${reference.id}`);
    },
    current() {
      return {
        status: reference.id === "running" ? "running" : "idle",
        archivedAt: reference.id === "archived" ? "yesterday" : null,
        pendingPermissions: reference.id === "permission" ? [{}] : [],
        backgroundWork: { count: reference.id === "background" ? 1 : 0 },
      };
    },
    async archive() {
      if (reference.id === "failed") throw new Error("连接已断开");
      calls.push(`archive:${reference.id}`);
    },
  }));
  assert.deepEqual(result, {
    archived: 1,
    skipped: 4,
    failed: [{ key: "local:failed", message: "连接已断开" }],
  });
  assert.deepEqual(
    calls.filter((call) => call.startsWith("archive:")),
    ["archive:done"],
  );
});

test("opening a directory rejects other hosts and unknown projects", async () => {
  const context = {
    paseo: {
      hosts: { list: async () => ({ self: { serverId: "local" } }) },
      projects: { list: async () => ({ projects: [] }) },
    },
  };
  await assert.rejects(
    openDirectory({ hostId: "remote", projectId: "project" }, context),
    /SIDEBAR_WRONG_HOST/,
  );
  await assert.rejects(
    openDirectory({ hostId: "local", projectId: "missing" }, context),
    /SIDEBAR_PROJECT_MISSING/,
  );
});

test("opening an authoritative project directory requests a visible window and reports launch errors", async (t) => {
  const directory = fileURLToPath(new URL("..", import.meta.url));
  const context = {
    paseo: {
      hosts: { list: async () => ({ self: { serverId: "local" } }) },
      projects: {
        list: async () => ({ projects: [{ projectId: "project", projectRootPath: directory }] }),
      },
    },
  };
  const calls = [];
  let launchError = null;
  const spawnMock = t.mock.method(childProcess, "spawn", (command, args, options) => {
    calls.push({ command, args, options });
    const child = new EventEmitter();
    child.unref = () => {};
    queueMicrotask(() => child.emit(launchError ? "error" : "spawn", launchError));
    return child;
  });
  syncBuiltinESMExports();
  t.after(() => {
    spawnMock.mock.restore();
    syncBuiltinESMExports();
  });
  assert.deepEqual(await openDirectory({ hostId: "local", projectId: "project" }, context), {
    opened: true,
  });
  assert.deepEqual(calls[0].args, [directory]);
  assert.equal(calls[0].options.windowsHide, false);
  assert.equal(calls[0].options.shell, false);
  assert.equal(
    calls[0].command,
    process.platform === "win32"
      ? "explorer.exe"
      : process.platform === "darwin"
        ? "open"
        : "xdg-open",
  );
  launchError = new Error("spawn explorer.exe ENOENT");
  await assert.rejects(openDirectory({ hostId: "local", projectId: "project" }, context), /ENOENT/);
});

test("activity time stays readable and handles invalid/future timestamps", () => {
  const now = Date.parse("2026-12-03T08:00:00Z");
  assert.equal(compactTime("2026-12-03T08:01:00Z", now), "刚刚");
  assert.equal(compactTime("2026-12-03T07:45:00Z", now), "15分");
  assert.equal(compactTime("2026-12-03T05:00:00Z", now), "3小时");
  assert.equal(compactTime("2026-12-01T08:00:00Z", now), "2天");
  assert.equal(compactTime("invalid", now), "");
});
