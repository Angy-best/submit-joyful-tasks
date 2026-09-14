// Shared grouping for the files a user attaches to a task, so the user view and
// the admin view show the exact same categories in the exact same order.
export const UPLOAD_FIELD_LABEL: Record<string, string> = {
  file_upload: "File upload",
  audio_upload: "Audio upload",
  image_upload: "Image upload",
  document_upload: "Document upload",
  video_upload: "Video upload",
  spreadsheet_upload: "Spreadsheet upload",
};

export type AttachmentGroup = {
  field: string;
  label: string;
  isMain: boolean;
  items: any[];
};

export function labelForUploadField(field: string): string {
  return UPLOAD_FIELD_LABEL[field] ?? field.replaceAll("_", " ").replace(/^\w/, (c) => c.toUpperCase());
}

/** Groups attachments by their upload field. The compulsory (pricing) field comes first. */
export function groupAttachments(files: any[] | null | undefined, mainField?: string | null): AttachmentGroup[] {
  const map = new Map<string, any[]>();
  for (const file of Array.isArray(files) ? files : []) {
    const field = String(file?.field || "file_upload");
    map.set(field, [...(map.get(field) ?? []), file]);
  }
  return [...map.entries()]
    .map(([field, items]) => ({ field, label: labelForUploadField(field), isMain: field === mainField, items }))
    .sort((a, b) => Number(b.isMain) - Number(a.isMain) || a.label.localeCompare(b.label));
}
