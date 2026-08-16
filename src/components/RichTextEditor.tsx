import { useEffect, useRef, useState } from "react";
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, Clipboard, Copy, Eraser,
  Highlighter, Italic, Link, List, ListOrdered, Redo2, Replace, Scissors,
  Strikethrough, Subscript, Superscript, Underline, Undo2, ChevronUp, ChevronDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";

// Very small allow-list sanitizer. Input text is authored by the customer and
// rendered back to the customer and to admins, so we strip anything scriptable.
const ALLOWED_TAGS = new Set([
  "P", "BR", "DIV", "SPAN", "B", "STRONG", "I", "EM", "U", "S", "STRIKE", "SUB", "SUP",
  "UL", "OL", "LI", "A", "H1", "H2", "H3", "BLOCKQUOTE",
]);

export function sanitizeRichText(html: string): string {
  if (!html) return "";
  if (typeof window === "undefined") return html.replace(/<script[\s\S]*?<\/script>/gi, "");
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const root = doc.body.firstElementChild as HTMLElement | null;
  if (!root) return "";
  const walk = (el: Element) => {
    for (const child of Array.from(el.children)) {
      if (!ALLOWED_TAGS.has(child.tagName)) {
        const text = doc.createTextNode(child.textContent ?? "");
        child.replaceWith(text);
        continue;
      }
      for (const attr of Array.from(child.attributes)) {
        const name = attr.name.toLowerCase();
        const keepHref = child.tagName === "A" && name === "href" && /^(https?:|mailto:)/i.test(attr.value);
        const keepStyle = name === "style" && /^(?:\s*(?:color|background-color|text-align|line-height)\s*:\s*(?:#[0-9a-f]{3,8}|rgb\([\d\s,.%]+\)|[a-z]+|left|right|center|justify|[\\d.]+)\s*;?\s*)+$/i.test(attr.value);
        if (!keepHref && !keepStyle) child.removeAttribute(attr.name);
      }
      if (child.tagName === "A") {
        child.setAttribute("target", "_blank");
        child.setAttribute("rel", "noopener noreferrer");
      }
      walk(child);
    }
  };
  walk(root);
  return root.innerHTML;
}

export function richTextToPlain(html: string): string {
  if (!html) return "";
  if (!/[<>]/.test(html)) return html;
  if (typeof window === "undefined") return html.replace(/<[^>]+>/g, " ");
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("br, p, div, li").forEach((el) => el.append("\n"));
  return (doc.body.textContent ?? "").replace(/\n{3,}/g, "\n\n").trim();
}

export function RichTextView({ html, className }: { html: string; className?: string }) {
  const plain = !/[<>]/.test(html ?? "");
  if (plain) return <div className={`whitespace-pre-line break-words ${className ?? ""}`}>{html}</div>;
  return (
    <div
      className={`rich-text break-words [&_ul]:list-disc [&_ol]:list-decimal [&_ul]:pl-5 [&_ol]:pl-5 ${className ?? ""}`}
      dangerouslySetInnerHTML={{ __html: sanitizeRichText(html ?? "") }}
    />
  );
}

type Cmd = { icon: any; cmd: string; label: string; value?: string };
const COMMANDS: Cmd[] = [
  { icon: Bold, cmd: "bold", label: "Bold" },
  { icon: Italic, cmd: "italic", label: "Italic" },
  { icon: Underline, cmd: "underline", label: "Underline" },
  { icon: Strikethrough, cmd: "strikeThrough", label: "Strikethrough" },
  { icon: Superscript, cmd: "superscript", label: "Superscript" },
  { icon: Subscript, cmd: "subscript", label: "Subscript" },
  { icon: List, cmd: "insertUnorderedList", label: "Bullet list" },
  { icon: ListOrdered, cmd: "insertOrderedList", label: "Numbered list" },
  { icon: AlignLeft, cmd: "justifyLeft", label: "Align left" },
  { icon: AlignCenter, cmd: "justifyCenter", label: "Align center" },
  { icon: AlignRight, cmd: "justifyRight", label: "Align right" },
  { icon: AlignJustify, cmd: "justifyFull", label: "Justify" },
  { icon: Undo2, cmd: "undo", label: "Undo" },
  { icon: Redo2, cmd: "redo", label: "Redo" },
  { icon: Copy, cmd: "copy", label: "Copy" },
  { icon: Scissors, cmd: "cut", label: "Cut" },
  { icon: Clipboard, cmd: "paste", label: "Paste" },
  { icon: Eraser, cmd: "removeFormat", label: "Clear formatting" },
];

export function RichTextEditor({
  value, onChange, placeholder, minHeight = 180, id, autoSaveKey,
}: {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeight?: number;
  id?: string;
  autoSaveKey?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [lineHeight, setLineHeight] = useState(1.6);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let next = value ?? "";
    if (!next && autoSaveKey) {
      try { next = localStorage.getItem(`rich-text-draft:${autoSaveKey}`) ?? ""; } catch {}
      if (next) onChange(next);
    }
    if (el.innerHTML !== next) el.innerHTML = next;
  }, [autoSaveKey, onChange, value]);

  function emit() {
    const clean = sanitizeRichText(ref.current?.innerHTML ?? "");
    onChange(clean);
    if (autoSaveKey) {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        try { localStorage.setItem(`rich-text-draft:${autoSaveKey}`, clean); } catch {}
      }, 300);
    }
  }

  function exec(cmd: string, value?: string) {
    ref.current?.focus();
    document.execCommand(cmd, false, value);
    emit();
  }


  function applyLineHeight(next: number) {
    const value = Math.min(3, Math.max(1, Math.round(next * 10) / 10));
    setLineHeight(value);
    const root = ref.current;
    if (!root) return;
    root.style.lineHeight = String(value);
    for (const child of Array.from(root.children) as HTMLElement[]) {
      child.style.lineHeight = String(value);
    }
    emit();
  }

  function addLink() {
    const url = window.prompt("Enter the full link URL");
    if (!url) return;
    const safe = /^(https?:|mailto:)/i.test(url) ? url : `https://${url}`;
    exec("createLink", safe);
  }

  function findReplace() {
    const find = window.prompt("Find text");
    if (!find || !ref.current) return;
    const replacement = window.prompt("Replace with") ?? "";
    ref.current.innerHTML = ref.current.innerHTML.split(find).join(replacement);
    emit();
  }

  function linkify() {
    const root = ref.current;
    if (!root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    while (walker.nextNode()) {
      const node = walker.currentNode as Text;
      if (node.parentElement?.tagName !== "A" && /https?:\/\/\S+/i.test(node.data)) nodes.push(node);
    }
    for (const node of nodes) {
      const frag = document.createDocumentFragment();
      for (const part of node.data.split(/(https?:\/\/[^\s<]+)/gi)) {
        if (/^https?:\/\//i.test(part)) {
          const a = document.createElement("a"); a.href = part; a.textContent = part; a.target = "_blank"; a.rel = "noopener noreferrer"; frag.append(a);
        } else frag.append(document.createTextNode(part));
      }
      node.replaceWith(frag);
    }
    emit();
  }

  return (
    <div className="rounded-md border border-input bg-background">
      <div className="flex flex-wrap items-center gap-1 border-b border-border p-1">
        {COMMANDS.map(({ icon: Icon, cmd, label }) => (
          <Button
            key={cmd}
            type="button"
            variant="ghost"
            size="icon"
            title={label}
            aria-label={label}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec(cmd, value)}
            className="h-8 w-8 text-muted-foreground"
          >
            <Icon className="h-4 w-4" />
          </Button>
        ))}
        <div className="flex items-center gap-0.5 rounded-md border border-border px-1" title="Line spacing">
          <span className="sr-only">Line spacing</span>
          <div className="flex flex-col justify-center gap-[2px] py-1" aria-hidden>
            <span className="block h-[1.5px] w-3.5 bg-muted-foreground" />
            <span className="block h-[1.5px] w-3.5 bg-muted-foreground" />
            <span className="block h-[1.5px] w-3.5 bg-muted-foreground" />
          </div>
          <button type="button" aria-label="Decrease line spacing" title="Decrease line spacing" onMouseDown={(e) => e.preventDefault()} onClick={() => applyLineHeight(lineHeight - 0.1)} className="text-muted-foreground hover:text-foreground"><ChevronDown className="h-3.5 w-3.5" /></button>
          <button type="button" aria-label="Increase line spacing" title="Increase line spacing" onMouseDown={(e) => e.preventDefault()} onClick={() => applyLineHeight(lineHeight + 0.1)} className="text-muted-foreground hover:text-foreground"><ChevronUp className="h-3.5 w-3.5" /></button>
          <span className="px-1 text-[11px] tabular-nums text-muted-foreground">{lineHeight.toFixed(1)}</span>
        </div>
        <Button type="button" variant="ghost" size="icon" title="Hyperlink" aria-label="Hyperlink" onMouseDown={(e) => e.preventDefault()} onClick={addLink} className="h-8 w-8 text-muted-foreground"><Link className="h-4 w-4" /></Button>
        <Button type="button" variant="ghost" size="icon" title="Find and replace" aria-label="Find and replace" onClick={findReplace} className="h-8 w-8 text-muted-foreground"><Replace className="h-4 w-4" /></Button>
        <label className="relative flex h-8 w-8 cursor-pointer items-center justify-center text-muted-foreground" title="Text color">
          <span className="sr-only">Text color</span><Bold className="h-4 w-4" />
          <input type="color" aria-label="Text color" className="absolute inset-0 cursor-pointer opacity-0" onChange={(e) => exec("foreColor", e.target.value)} />
        </label>
        <label className="relative flex h-8 w-8 cursor-pointer items-center justify-center text-muted-foreground" title="Highlight text">
          <span className="sr-only">Highlight text</span><Highlighter className="h-4 w-4" />
          <input type="color" aria-label="Highlight text" className="absolute inset-0 cursor-pointer opacity-0" onChange={(e) => exec("hiliteColor", e.target.value)} />
        </label>
      </div>
      <div
        id={id}
        ref={ref}
        contentEditable
        suppressContentEditableWarning
        spellCheck
        autoCorrect="on"
        autoCapitalize="sentences"
        data-placeholder={placeholder}
        onInput={emit}
        onBlur={linkify}
        onKeyDown={(e) => {
          if (e.key !== " ") return;
          const selection = window.getSelection();
          const text = selection?.anchorNode?.textContent ?? "";
          if (/^[-*]$/.test(text.trim())) { e.preventDefault(); document.execCommand("insertUnorderedList"); emit(); }
          else if (/^1\.$/.test(text.trim())) { e.preventDefault(); document.execCommand("insertOrderedList"); emit(); }
          else if (/^#{1,3}$/.test(text.trim())) { e.preventDefault(); exec("formatBlock", `h${text.trim().length}`); }
        }}
        onPaste={(e) => {
          e.preventDefault();
          const html = e.clipboardData.getData("text/html");
          const text = e.clipboardData.getData("text/plain");
          document.execCommand("insertHTML", false, html ? sanitizeRichText(html) : text.replace(/\n/g, "<br>"));
          emit();
        }}
        style={{ minHeight, lineHeight }}
        className="rich-text w-full overflow-auto break-words px-3 py-2 text-sm outline-none [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5 empty:before:text-muted-foreground empty:before:content-[attr(data-placeholder)]"
      />
    </div>
  );
}
