"use client";

import { useCallback, useEffect, useId, useState, type ReactNode } from "react";

/**
 * A modal built on the native <dialog>: focus is trapped and restored, Escape closes it,
 * and the page behind can't be scrolled or clicked. Clicking the backdrop closes it too.
 * `children` gets a `close` function, for Cancel buttons and after a successful save.
 */
export function Dialog({
  trigger,
  triggerClassName,
  title,
  description,
  children,
}: {
  trigger: ReactNode;
  triggerClassName?: string;
  title: string;
  description?: ReactNode;
  children: (close: () => void) => ReactNode;
}) {
  // A callback ref kept in state, so `close` can be handed to children during render.
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null);
  const titleId = useId();
  const close = useCallback(() => dialog?.close(), [dialog]);

  // Stop the page behind from scrolling while the dialog is open.
  useEffect(() => {
    if (!dialog) return;
    const sync = () => document.documentElement.classList.toggle("overflow-hidden", dialog.open);
    dialog.addEventListener("close", sync);
    return () => {
      dialog.removeEventListener("close", sync);
      document.documentElement.classList.remove("overflow-hidden");
    };
  }, [dialog]);

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        className={triggerClassName}
        onClick={() => {
          dialog?.showModal();
          document.documentElement.classList.add("overflow-hidden");
        }}
      >
        {trigger}
      </button>
      <dialog
        ref={setDialog}
        aria-labelledby={titleId}
        className="dialog"
        onClick={(e) => {
          // A click on the dialog element itself (not its content) is a click on the backdrop.
          if (e.target === e.currentTarget) close();
        }}
      >
        <div className="max-h-[calc(100dvh-2rem)] overflow-y-auto p-6 sm:p-7">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <h2 id={titleId} className="text-2xl font-bold">
                {title}
              </h2>
              {description && <div className="mt-1 text-sm text-muted">{description}</div>}
            </div>
            <button type="button" onClick={close} aria-label="Close" className="btn-quiet -mr-2 -mt-1 h-9 w-9 p-0 text-lg">
              ✕
            </button>
          </div>
          {children(close)}
        </div>
      </dialog>
    </>
  );
}
