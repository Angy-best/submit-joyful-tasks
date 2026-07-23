import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export type PreviewFile = { url: string; name: string; mime: string };

function guessKind(file: PreviewFile) {
  const name = (file.name || "").toLowerCase();
  const mime = (file.mime || "").toLowerCase();
  const ext = name.includes(".") ? name.split(".").pop() ?? "" : "";
  const isImage = mime.startsWith("image/") || ["png","jpg","jpeg","gif","webp","svg","bmp","avif"].includes(ext);
  const isAudio = mime.startsWith("audio/") || ["mp3","wav","m4a","ogg","aac","flac"].includes(ext);
  const isVideo = mime.startsWith("video/") || ["mp4","mov","webm","mkv","avi"].includes(ext);
  const isPdf = mime === "application/pdf" || ext === "pdf";
  const isText = mime.startsWith("text/") || ["txt","md","csv","json","log","xml","yml","yaml"].includes(ext);
  return { isImage, isAudio, isVideo, isPdf, isText };
}

export function FilePreviewDialog({ file, onClose }: { file: PreviewFile | null; onClose: () => void }) {
  const k = file ? guessKind(file) : null;

  return (
    <Dialog open={!!file} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle className="break-words">{file?.name}</DialogTitle>
        </DialogHeader>
        {file && k && (
          <div className="mt-2">
            {k.isImage && <img src={file.url} alt={file.name} className="max-h-[70vh] w-full object-contain rounded" />}
            {k.isAudio && <audio src={file.url} controls className="w-full" />}
            {k.isVideo && <video src={file.url} controls className="max-h-[70vh] w-full rounded" />}
            {k.isPdf && <iframe src={file.url} title={file.name} className="h-[70vh] w-full rounded border border-border" />}
            {k.isText && <iframe src={file.url} title={file.name} className="h-[70vh] w-full rounded border border-border bg-white" />}
            {!k.isImage && !k.isAudio && !k.isVideo && !k.isPdf && !k.isText && (
              <div className="space-y-3">
                <iframe src={file.url} title={file.name} className="h-[60vh] w-full rounded border border-border" />
                <p className="text-xs text-muted-foreground">
                  If the preview doesn't render,{" "}
                  <a href={file.url} target="_blank" rel="noreferrer" className="underline text-primary">open in a new tab</a>.
                </p>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
