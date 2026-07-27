import { useEffect, useRef } from "react";
import { Bold, Italic, Underline, List, ListOrdered, Eraser } from "lucide-react";

// Very small allow-list sanitizer. Input text is authored by the customer and
// rendered back to the customer and to admins, so we strip anything scriptable.
const ALLOWED_TAGS = new Set([
  "P", "BR", "DIV", "SPAN", "B", "STRONG", "I", "EM", "U", "UL", "OL", "LI", "A",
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
        if (!keepHref) child.removeAttribute(attr.name);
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

type Cmd = { icon: any; cmd: string; label: string };
const COMMANDS: Cmd[] = [
  { icon: Bold, cmd: "bold", label: "Bold" },
  { icon: Italic, cmd: "italic", label: "Italic" },
  { icon: Underline, cmd: "underline", label: "Underline" },
  { icon: List, cmd: "insertUnorderedList", label: "Bullet list" },
  { icon: ListOrdered, cmd: "insertOrderedList", label: "Numbered list" },
  { icon: Eraser, cmd: "removeFormat", label: "Clear formatting" },
];

export function RichTextEditor({
  value, onChange, placeholder, minHeight = 180, id,
}: {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeight?: number;
  id?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.innerHTML !== (value ?? "")) el.innerHTML = value ?? "";
  }, [value]);

  function exec(cmd: string) {
    ref.current?.focus();
    document.execCommand(cmd, false);
    onChange(sanitizeRichText(ref.current?.innerHTML ?? ""));
  }

  return (
    <div className="rounded-md border border-input bg-background">
      <div className="flex flex-wrap items-center gap-1 border-b border-border p-1">
        {COMMANDS.map(({ icon: Icon, cmd, label }) => (
          <button
            key={cmd}
            type="button"
            title={label}
            aria-label={label}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec(cmd)}
            className="rounded p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <Icon className="h-4 w-4" />
          </button>
        ))}
      </div>
      <div
        id={id}
        ref={ref}
        contentEditable
        suppressContentEditableWarning
        data-placeholder={placeholder}
        onInput={() => onChange(sanitizeRichText(ref.current?.innerHTML ?? ""))}
        onBlur={() => onChange(sanitizeRichText(ref.current?.innerHTML ?? ""))}
        onPaste={(e) => {
          e.preventDefault();
          const text = e.clipboardData.getData("text/plain");
          document.execCommand("insertText", false, text);
        }}
        style={{ minHeight }}
        className="rich-text w-full overflow-auto break-words px-3 py-2 text-sm outline-none [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5 empty:before:text-muted-foreground empty:before:content-[attr(data-placeholder)]"
      />
    </div>
  );
}
