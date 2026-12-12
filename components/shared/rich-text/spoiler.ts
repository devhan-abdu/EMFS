import { Mark, mergeAttributes } from '@tiptap/core';

/** Telegram spoiler, rendered/parsed as <tg-spoiler>. Shortcut matches Telegram: Ctrl/Cmd+Shift+P. */
export const Spoiler = Mark.create({
  name: 'spoiler',

  parseHTML() {
    return [{ tag: 'tg-spoiler' }, { tag: 'span.tg-spoiler' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['tg-spoiler', mergeAttributes(HTMLAttributes), 0];
  },

  addKeyboardShortcuts() {
    return {
      'Mod-Shift-p': () => this.editor.commands.toggleMark(this.name),
    };
  },
});
