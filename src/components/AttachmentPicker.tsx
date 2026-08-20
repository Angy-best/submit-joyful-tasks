import { useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Plus, Trash2, File as FileIcon } from "lucide-react";

export type Attachment = { name: string; path: string; size?: number; mime?: string };

export function AttachmentPicker({
  value,
  onChange,
  folder,
  label = "Attachments (optional)",
  compact = false,
  allowMultiple = false,
}: {
  value: Attachment[];
  onChange: (next: Attachment[]) => void;
  folder: string;
  label?: string;
  compact?: boolean;
  allowMultiple?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  async function upload(files: FileList | null) {
    if (!files || files.length === 0) return;
    if (!allowMultiple && value.length > 0) {
      toast.error("Only one file can be uploaded here. Delete the current file first.");
      return;
    }
    setUploading(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      const uid = auth.user?.id ?? "user";
      const done: Attachment[] = [];
      for (const file of Array.from(files).slice(0, allowMultiple ? undefined : 1)) {
        const path = `${uid}/${folder}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
        const { error } = await supabase.storage
          .from("order-uploads")
          .upload(path, file, { upsert: false, contentType: file.type });
        if (error) { toast.error(error.message); continue; }
        done.push({ name: file.name, path, size: file.size, mime: file.type });
      }
      if (done.length) onChange([...value, ...done]);
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function remove(idx: number) {
    const f = value[idx];
    if (f?.path) {
      try { await supabase.storage.from("order-uploads").remove([f.path]); } catch { /* ignore */ }
    }
    onChange(value.filter((_, i) => i !== idx));
  }

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {!compact && <p className="text-sm font-medium">{label}</p>}
        <input ref={inputRef} type="file" multiple={allowMultiple} hidden onChange={(e) => upload(e.target.files)} />
        <Button
          type="button"
          size={compact ? "icon" : "sm"}
          variant="outline"
          onClick={() => inputRef.current?.click()}
          disabled={uploading || (!allowMultiple && value.length > 0)}
          aria-label="Add attachment"
        >
          <Plus className="h-4 w-4" />
          {!compact && <span className="ml-1">{uploading ? "Uploading…" : "Add file"}</span>}
        </Button>
      </div>
      {value.length > 0 && (
        <ul className="mt-2 space-y-1">
          {value.map((f, i) => (
            <li
              key={i}
              className="grid grid-cols-1 gap-2 rounded-md border border-border p-2 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start"
            >
              <span className="flex min-w-0 items-start gap-2 break-words">
                <FileIcon className="mt-0.5 h-3 w-3 shrink-0" />
                <span className="min-w-0 break-words">{f.name}</span>
              </span>
              <Button type="button" size="sm" variant="ghost" className="justify-self-start sm:justify-self-end" onClick={() => remove(i)}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function AttachmentList({
  files,
  onDownload,
}: {
  files: any[];
  onDownload: (path: string) => void;
}) {
  if (!Array.isArray(files) || files.length === 0) return null;
  return (
    <ul className="mt-2 space-y-1">
      {files.map((f: any, i: number) => (
        <li
          key={i}
          className="grid grid-cols-1 gap-2 rounded-md border border-border bg-card p-2 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start"
        >
          <span className="flex min-w-0 items-start gap-2">
            <FileIcon className="mt-0.5 h-3 w-3 shrink-0 text-muted-foreground" />
            <span className="min-w-0 break-words">{f.name}</span>
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="justify-self-start sm:justify-self-end"
            onClick={() => onDownload(f.path)}
          >
            Download
          </Button>
        </li>
      ))}
    </ul>
  );
}
