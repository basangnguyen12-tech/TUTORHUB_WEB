import { X } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import {
  forwardRef,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from "react";
import { cx } from "./utils";

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

export const DialogTitle = forwardRef<
  HTMLHeadingElement,
  ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(function DialogTitle({ className, ...props }, ref) {
  return (
    <DialogPrimitive.Title
      {...props}
      className={cx("th-dialog-title", className)}
      ref={ref}
    />
  );
});

export const DialogDescription = forwardRef<
  HTMLParagraphElement,
  ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(function DialogDescription({ className, ...props }, ref) {
  return (
    <DialogPrimitive.Description
      {...props}
      className={cx("th-dialog-description", className)}
      ref={ref}
    />
  );
});

export interface DialogContentProps extends ComponentPropsWithoutRef<
  typeof DialogPrimitive.Content
> {
  closeLabel?: string;
  hideClose?: boolean;
  /**
   * What the dialog is about, drawn in a round badge above its title. Every
   * confirmation and form has one; viewers and palettes with a layout of
   * their own go without.
   */
  icon?: ReactNode;
  /** `lg` is for forms with fields side by side. */
  size?: "md" | "lg";
}

export const DialogContent = forwardRef<HTMLDivElement, DialogContentProps>(
  function DialogContent(
    {
      children,
      className,
      closeLabel = "Đóng",
      hideClose = false,
      icon,
      size = "md",
      ...props
    },
    ref,
  ) {
    return (
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="th-dialog-overlay" />
        <DialogPrimitive.Content
          {...props}
          className={cx(
            "th-dialog-content",
            size === "lg" && "th-dialog-content--lg",
            Boolean(icon) && "th-dialog-content--card",
            className,
          )}
          ref={ref}
        >
          {icon && (
            <span aria-hidden="true" className="th-dialog-icon">
              {icon}
            </span>
          )}
          {children}
          {!hideClose && (
            <DialogPrimitive.Close
              aria-label={closeLabel}
              className="th-dialog-close"
            >
              <X aria-hidden="true" />
            </DialogPrimitive.Close>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    );
  },
);

export const DialogFooter = forwardRef<
  HTMLDivElement,
  ComponentPropsWithoutRef<"div">
>(function DialogFooter({ className, ...props }, ref) {
  return (
    <div {...props} className={cx("th-dialog-footer", className)} ref={ref} />
  );
});

export const Drawer = DialogPrimitive.Root;
export const DrawerTrigger = DialogPrimitive.Trigger;
export const DrawerClose = DialogPrimitive.Close;
export const DrawerTitle = DialogTitle;
export const DrawerDescription = DialogDescription;

export interface DrawerContentProps extends DialogContentProps {
  side?: "left" | "right";
}

export const DrawerContent = forwardRef<HTMLDivElement, DrawerContentProps>(
  function DrawerContent({ className, side = "right", ...props }, ref) {
    return (
      <DialogContent
        {...props}
        className={cx(
          "th-drawer-content",
          `th-drawer-content--${side}`,
          className,
        )}
        ref={ref}
      />
    );
  },
);
