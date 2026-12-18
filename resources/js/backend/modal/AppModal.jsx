import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@backend/components/ui/dialog";

export function AppModal({
  openModal,
  onClose,
  title,
  subTitle='',
  children,
  footer,
  maxWidth = "min-w-[60%]",
  contentProps = {},
}) {
  const { className = "", ...dialogContentProps } = contentProps;

  return (
    <Dialog open={openModal} onOpenChange={onClose}>
      <DialogContent
        {...dialogContentProps}
        className={`max-h-[90vh] flex flex-col ${maxWidth} ${className}`}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {subTitle && <p className="text-xs">{subTitle}</p>}
        </DialogHeader>
        {/* Body */}
        <div className="h-fit max-h-[90vh] overflow-y-auto scrollbar-hide">{children}</div>
        {/* Footer */}
        {footer && <DialogFooter>{footer}</DialogFooter>}
      </DialogContent>
    </Dialog>
  );
}
