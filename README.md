# Codex-style conversations for Paseo

A project and conversation sidebar for Paseo, inspired by the organization and context menus of Codex. This is an independent community plugin. Its interface follows Paseo's language setting, with English and Simplified Chinese translations.

![Sidebar with sample conversations](assets/sidebar.jpg)

## Requirements and setup

Requires Paseo 0.17.4 or later. Windows desktop and web behavior has been tested. macOS/Linux folder openers and native mobile behavior have not been verified.

Install directly from GitHub:

```sh
paseo plugin add git:fanqingxuan/paseo-codex-conversations
```

After enabling it, select **Conversations (Codex style)** / **会话侧栏（Codex 风格）** under Paseo's sidebar settings. Hiding and restoring projects is available under the plugin's **Sidebar layout** / **侧栏布局** settings.

## Features

The interface updates when you change Paseo's language. Other languages fall back to English. Conversation titles, project names, and custom aliases remain as entered. Open menus and dialogs close during a language change so their text cannot remain in the previous language.

- Conversations directly under projects; projects can be collapsed or expanded.
- Pinned conversations, custom sidebar sections, project ordering, and a five-conversation preview per project.
- Conversation context menus for aliases, pinning, unread flags, sidebar organization, copying, and archiving.
- Copy deep link (**L**), copy as Markdown (**M**), and copy working directory (**D**) in the copy submenu.
- Project menus for aliases, pinning, sections, opening a folder, archiving finished chats, and hiding a project.

![Copy submenu](assets/copy-menu.jpg)

## Behavior and limitations

Aliases, pins, manual unread flags, project assignments, sections, and ordering are device-scoped sidebar settings. These changes affect this sidebar's presentation. They do not rename the real conversation or move its underlying workspace. Archiving uses the real Paseo operation; the plugin checks eligibility again immediately before archiving. Project archiving can partially succeed, and reports failures for retry.

Markdown copying exports user and assistant message bodies, preserving their Markdown. It reads all available history pages and fails if the history is replaced or pagination becomes inconsistent. Reasoning and tool-internal records are excluded. Copy working directory reads the conversation's actual `cwd`, including worktree directories.

Links use Paseo's deep-link scheme and require access to the same host. The share action copies a link and does not create a public web transcript. Creating chat branches and opening a specific chat in a new native window remain disabled in this release.

## Data access and local commands

The plugin reads project/workspace/conversation metadata through Paseo, reads history when Markdown export is requested, writes chosen text to the clipboard, and saves device-scoped layout settings. It adds no external API calls, downloads, or provider requests.

Opening a folder checks that the project belongs to the handler's host, looks up the authoritative project directory, checks that it is a directory, and launches `explorer.exe`, `open`, or `xdg-open` without a shell. This happens on the daemon host, which must have an interactive desktop for a window to appear. No arbitrary directory path is accepted by the RPC. Project hiding does not delete files.

## Development

Use Node.js 22.19 or later. Paseo supplies the runtime libraries; dependencies in this repository are development/typechecking tools. This plugin has no publication build step or runtime dependency installation.

```sh
npm install --ignore-scripts
npm run typecheck
npm run lint
npm test
```

All screenshots use demonstration data. Local logs, user settings, personal screenshots, and dependency directories are excluded from the publication source.

For the Chinese listing description, see [OVERVIEW.zh-CN.md](OVERVIEW.zh-CN.md).

## License

[MIT](LICENSE), copyright 2026 fanqingxuan.
