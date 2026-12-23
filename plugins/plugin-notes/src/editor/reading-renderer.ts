/**
 * @file 阅读视图 Markdown 安全渲染器（markdown-it）
 * @description 禁用原始 HTML（防 XSS）渲染标准 GFM 语法，并为 ATX 标题注入行号锚点与只读任务复选框样式。
 */

import MarkdownIt from 'markdown-it';

const md = new MarkdownIt({
  html: false,
  linkify: true,
  breaks: false,
  typographer: false,
});

// 为每个标题标签注入 data-line 属性，支持右侧大纲点击平滑滚动定位
const defaultHeadingOpen = md.renderer.rules.heading_open;
md.renderer.rules.heading_open = (tokens, idx, options, env, self) => {
  const token = tokens[idx];
  if (token.map && token.map.length > 0) {
    token.attrSet('data-line', String(token.map[0] + 1));
  }
  if (defaultHeadingOpen) {
    return defaultHeadingOpen(tokens, idx, options, env, self);
  }
  return self.renderToken(tokens, idx, options);
};

// 将 GFM 任务列表项 [ ] / [x] 渲染为只读复选框（不依赖 raw HTML 开关）
const defaultListItemOpen = md.renderer.rules.list_item_open;
md.renderer.rules.list_item_open = (tokens, idx, options, env, self) => {
  const inlineToken = tokens[idx + 2];
  if (inlineToken && inlineToken.type === 'inline') {
    const match = /^\[([ xX])\]\s+/.exec(inlineToken.content);
    if (match) {
      const checked = match[1].toLowerCase() === 'x';
      tokens[idx].attrJoin('class', checked ? 'task-item task-item-done' : 'task-item');
      inlineToken.content = inlineToken.content.slice(match[0].length);
      if (inlineToken.children && inlineToken.children.length > 0) {
        const firstChild = inlineToken.children[0];
        if (firstChild.type === 'text') {
          firstChild.content = firstChild.content.replace(/^\[([ xX])\]\s+/, '');
        }
      }
      const renderedOpen = defaultListItemOpen
        ? defaultListItemOpen(tokens, idx, options, env, self)
        : self.renderToken(tokens, idx, options);
      const checkedAttr = checked ? ' checked' : '';
      return `${renderedOpen}<input class="reading-checkbox" type="checkbox" disabled${checkedAttr} aria-hidden="true" />`;
    }
  }
  if (defaultListItemOpen) {
    return defaultListItemOpen(tokens, idx, options, env, self);
  }
  return self.renderToken(tokens, idx, options);
};

/**
 * 将 Markdown 文本渲染为安全的阅读视图 HTML 字符串。
 */
export function renderReadingHtml(markdown: string): string {
  return md.render(markdown);
}
