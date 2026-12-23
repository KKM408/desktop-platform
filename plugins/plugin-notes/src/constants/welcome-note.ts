/**
 * @file 默认示例笔记与本地草稿存储常量
 * @description 提供首次打开笔记工作台时展示的 Obsidian 风格实时预览示例文档及草稿键名。
 */

export const DRAFT_STORAGE_KEY = 'plugin-notes:draft:v1';

export const WELCOME_MARKDOWN = `# Obsidian 风格 Markdown 笔记工作台

> 本插件运行在独立的 \`WebContentsView\` 进程与 \`plugin://com.acme.notes/\` 沙箱中，内核采用 **CodeMirror 6 + Lezer** 增量语法树。

## 实时预览体验（Live Preview）

试着把鼠标点击到任意一行，观察 **光标感知渲染**：

- 光标离开时自动隐藏 \`**\`、\`*\`、\`##\`、\`>\` 等原始符号，呈现所见即所得排版
- 光标移入该行或该语法节点时，**立即露出原始 Markdown 源码**，100% 保真纯文本
- 支持 **粗体**、*斜体*、~~删除线~~ 与 \`inline code\` 混合排版

## 可交互任务清单

点击下方复选框可直接修改底层 Markdown 文本中的 \`[ ]\` / \`[x]\`：

- [x] 接入 CodeMirror 6 + Lezer 增量解析器
- [x] 实现实时预览 / 纯源码 / 阅读视图三模式无损切换
- [x] 接入基座受控能力 \`dialog.openFile\` / \`fs.readFile\` / \`fs.writeFile\`
- [ ] 点击上方「打开 .md」或按 \`Cmd/Ctrl + S\` 测试本地文件读写闭环

---

## 代码块语法高亮

\`\`\`ts
import { sdk } from '@desktop-platform/plugin-sdk';

export async function openLocalMarkdown(): Promise<string | null> {
  const picked = await sdk.dialog.openFile({
    filters: [{ name: 'Markdown', extensions: ['md', 'markdown'] }],
  });
  if (picked.canceled || picked.filePaths.length === 0) {
    return null;
  }
  const result = await sdk.fs.readFile({ filePath: picked.filePaths[0] });
  return result.content;
}
\`\`\`

## 架构说明

| 能力维度 | 实现机制 |
| :--- | :--- |
| 编辑器内核 | CodeMirror 6 不可变状态 + 虚拟滚动 |
| 实时预览 | Lezer 语法树 + Decoration / WidgetType |
| 本地读写 | 基座 5 重权限守卫 + 系统弹窗路径授权 |
`;
