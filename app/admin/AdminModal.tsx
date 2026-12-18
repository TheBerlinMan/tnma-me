"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";

/**
 * A popup over the page: a native modal <dialog>, so focus stays inside it,
 * the page behind can't be clicked, and Escape closes it. Clicking the dimmed
 * backdrop closes it too, unless `busy` (mid-upload or mid-save).
 */
const AdminModal = ({
  open,
  onClose,
  title,
  busy = false,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  busy?: boolean;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) => {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      onClick={(e) => {
        // A click on the dialog element itself (not its contents) is a click on the backdrop.
        if (e.target === e.currentTarget && !busy) onClose();
      }}
      className="m-auto w-[min(44rem,calc(100vw-2rem))] max-h-[min(52rem,calc(100vh-2rem))] rounded-sm border border-gray-200 bg-white p-0 font-light text-black shadow-xl backdrop:bg-fixed-black/30"
    >
      {open && (
        <div className="flex max-h-[min(52rem,calc(100vh-2rem))] flex-col">
          <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
            <h2 className="text-base font-normal">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              aria-label="Close"
              className="inline-flex h-8 w-8 items-center justify-center text-gray-500 transition-colors hover:text-black disabled:opacity-40 cursor-pointer"
            >
              <X size={18} strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
          {footer && <div className="border-t border-gray-200 px-6 py-4">{footer}</div>}
        </div>
      )}
    </dialog>
  );
};

export default AdminModal;
