import { Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Delete with a confirmation step, so nothing is removed by a stray tap. */
export function DeleteButton({
  title,
  description,
  onConfirm,
  pending,
  compact,
  className,
  label = "Fshi",
}: {
  title: string;
  description: ReactNode;
  onConfirm: () => void;
  pending?: boolean;
  /** Icon-only button (for cards and lists). */
  compact?: boolean;
  className?: string;
  label?: string;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        {compact ? (
          <button
            type="button"
            aria-label={label}
            title={label}
            onClick={(e) => e.stopPropagation()}
            className={cn(
              "inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive",
              className,
            )}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        ) : (
          <Button
            variant="outline"
            className={cn("text-destructive hover:text-destructive", className)}
          >
            <Trash2 /> {label}
          </Button>
        )}
      </AlertDialogTrigger>
      <AlertDialogContent onClick={(e) => e.stopPropagation()}>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Anulo</AlertDialogCancel>
          <AlertDialogAction
            disabled={pending}
            onClick={onConfirm}
            className="bg-destructive text-white hover:bg-destructive/90"
          >
            {pending ? "Duke fshirë…" : "Po, fshije"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
