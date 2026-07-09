import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Share2, FileText, Sheet } from "lucide-react";

export function ShareExportMenu({ onPdf, onXlsx, label = "Share" }: { onPdf: () => void; onXlsx: () => void; label?: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" aria-label={label}>
          <Share2 className="h-4 w-4 mr-1" /> {label}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={onPdf}><FileText className="h-4 w-4 mr-2" /> Download PDF</DropdownMenuItem>
        <DropdownMenuItem onClick={onXlsx}><Sheet className="h-4 w-4 mr-2" /> Download spreadsheet</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
