'use client';

import { useEffect, useRef } from 'react';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import { BubbleMenu } from '@tiptap/react/menus';
import StarterKit from '@tiptap/starter-kit';
import {
  Bold,
  Code,
  EyeOff,
  Italic,
  Link2,
  Quote,
  Strikethrough,
  Underline,
} from 'lucide-react';

import { fromTelegramHtml, toTelegramHtml } from '@/lib/telegram/rich-text';
import { Spoiler } from './rich-text/spoiler';

interface RichTextEditorProps {
  /** Telegram HTML (what is stored in the db and sent by the bot). */
  value: string;
  onChange: (value: string) => void;
  readOnly?: boolean;
  /** Focus the editor immediately when mounted */
  autoFocus?: boolean;
  /** Triggered when the editor loses focus (blur / focus out) */
  onBlur?: (value: string) => void;
  /** 1024 for a post with an image (caption), 4096 for text only. */
  maxLength?: number;
}

const BUBBLE_MENU_OPTIONS = { placement: 'top' } as const;

export default function RichTextEditor({
  value,
  onChange,
  readOnly = false,
  autoFocus = false,
  onBlur,
  maxLength = 4096,
}: RichTextEditorProps) {
  const lastEmitted = useRef(value);

  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    editable: !readOnly,
    autofocus: autoFocus ? 'end' : false,
    extensions: [
      StarterKit.configure({
        heading: false,
        bulletList: false,
        orderedList: false,
        listItem: false,
        listKeymap: false,
        codeBlock: false,
        horizontalRule: false,
        trailingNode: false,
        link: { openOnClick: false, autolink: true },
      }),
      Spoiler,
    ],
    content: fromTelegramHtml(value),
    editorProps: {
      attributes: {
        class:
          'min-h-[180px] max-h-[55vh] overflow-y-auto px-4 py-3 text-sm leading-relaxed outline-none ' +
          '[&_p]:my-0 [&_p]:min-h-[1.5em] ' +
          '[&_blockquote]:my-1 [&_blockquote]:border-l-2 [&_blockquote]:border-primary/50 [&_blockquote]:pl-3 ' +
          '[&_a]:text-primary [&_a]:underline [&_a]:underline-offset-2 ' +
          '[&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:font-mono ' +
          '[&_tg-spoiler]:rounded-sm [&_tg-spoiler]:bg-muted-foreground/30',
      },
    },
    onUpdate({ editor }) {
      const html = editor.isEmpty ? '' : toTelegramHtml(editor.getJSON());
      lastEmitted.current = html;
      onChange(html);
    },
    onBlur({ editor }) {
      if (onBlur) {
        const html = editor.isEmpty ? '' : toTelegramHtml(editor.getJSON());
        onBlur(html);
      }
    },
  });

  useEffect(() => {
    if (!editor || value === lastEmitted.current) return;
    lastEmitted.current = value;
    editor.commands.setContent(fromTelegramHtml(value), { emitUpdate: false });
  }, [value, editor]);

  useEffect(() => {
    editor?.setEditable(!readOnly);
  }, [editor, readOnly]);

  if (!editor) return null;

  const count = editor.getText({ blockSeparator: '\n' }).length;
  const over = count > maxLength;

  return (
    <div className="rounded-xl border border-border bg-card focus-within:ring-2 focus-within:ring-ring/40">
      <BubbleMenu
        editor={editor}
        options={BUBBLE_MENU_OPTIONS}
        className="flex items-center gap-0.5 rounded-lg border border-border bg-popover p-1 shadow-lg"
      >
        <Btn
          editor={editor}
          label="Bold (Ctrl+B)"
          mark="bold"
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          <Bold className="size-4" />
        </Btn>
        <Btn
          editor={editor}
          label="Italic (Ctrl+I)"
          mark="italic"
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <Italic className="size-4" />
        </Btn>
        <Btn
          editor={editor}
          label="Underline (Ctrl+U)"
          mark="underline"
          onClick={() => editor.chain().focus().toggleUnderline().run()}
        >
          <Underline className="size-4" />
        </Btn>
        <Btn
          editor={editor}
          label="Strikethrough (Ctrl+Shift+S)"
          mark="strike"
          onClick={() => editor.chain().focus().toggleStrike().run()}
        >
          <Strikethrough className="size-4" />
        </Btn>
        <Btn
          editor={editor}
          label="Spoiler (Ctrl+Shift+P)"
          mark="spoiler"
          onClick={() => editor.chain().focus().toggleMark('spoiler').run()}
        >
          <EyeOff className="size-4" />
        </Btn>
        <Btn
          editor={editor}
          label="Monospace"
          mark="code"
          onClick={() => editor.chain().focus().toggleCode().run()}
        >
          <Code className="size-4" />
        </Btn>
        <Btn
          editor={editor}
          label="Quote"
          mark="blockquote"
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
        >
          <Quote className="size-4" />
        </Btn>
        <Btn
          editor={editor}
          label="Link"
          mark="link"
          onClick={() => setLink(editor)}
        >
          <Link2 className="size-4" />
        </Btn>
      </BubbleMenu>

      <EditorContent editor={editor} />

      <div className="flex justify-end border-t border-border/60 px-3 py-1.5 text-xs">
        <span
          className={
            over ? 'font-medium text-destructive' : 'text-muted-foreground'
          }
        >
          {count} / {maxLength}
        </span>
      </div>
    </div>
  );
}

function setLink(editor: Editor) {
  const previous = editor.getAttributes('link').href as string | undefined;
  const url = window.prompt('Link URL', previous ?? 'https://');
  if (url === null) return;
  const chain = editor.chain().focus().extendMarkRange('link');
  if (url.trim() === '') chain.unsetLink().run();
  else chain.setLink({ href: url.trim() }).run();
}

function Btn({
  editor,
  mark,
  label,
  onClick,
  children,
}: {
  editor: Editor;
  mark: string;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  const active = editor.isActive(mark);
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={
        'flex size-8 items-center justify-center rounded-md transition-colors hover:bg-muted ' +
        (active ? 'bg-accent text-accent-foreground' : 'text-muted-foreground')
      }
    >
      {children}
    </button>
  );
}
