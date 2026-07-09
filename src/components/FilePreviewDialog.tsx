import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export type PreviewFile = { url: string; name: string; mime: string };

export function FilePreviewDialog({ file, onClose }: { file: PreviewFile | null; onClose: () => void }) {
  const isImage = file?.mime?.startsWith("image/");
  const isAudio = file?.mime?.startsWith("audio/");
  const isVideo = file?.mime?.startsWith("video/");
  const isPdf = file?.mime === "application/pdf" || file?.name?.toLowerCase().endsWith(".pdf");

  return (
    <Dialog open={!!file} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="truncate">{file?.name}</DialogTitle>
        </DialogHeader>
        {file && (
          <div className="mt-2">
            {isImage && <img src={file.url} alt={file.name} className="max-h-[70vh] w-full object-contain rounded" />}
            {isAudio && <audio src={file.url} controls className="w-full" />}
            {isVideo && <video src={file.url} controls className="max-h-[70vh] w-full rounded" />}
            {isPdf && <iframe src={file.url} title={file.name} className="h-[70vh] w-full rounded border border-border" />}
            {!isImage && !isAudio && !isVideo && !isPdf && (
              <p className="text-sm text-muted-foreground">
                Preview not available for this file type.{" "}
                <a href={file.url} target="_blank" rel="noreferrer" className="underline">Open in a new tab</a>.
              </p>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
