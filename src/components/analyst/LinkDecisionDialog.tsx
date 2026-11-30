"use client";

import { useRef, useState } from "react";
import { colorTransition, controlFocus, primaryButton, secondaryButton } from "@/components/ui/button-styles";

const actionLabels = { confirm: "Xác nhận", reject: "Từ chối", remove: "Gỡ liên kết" };
type Decision = keyof typeof actionLabels;
const dangerButton = `inline-flex min-h-12 items-center rounded-full border border-danger bg-surface px-4 text-sm font-semibold text-danger hover:bg-danger-bg ${colorTransition} ${controlFocus}`;
const disabledStyle = "disabled:cursor-not-allowed disabled:border-line disabled:bg-line disabled:text-ink-600 disabled:hover:bg-line";

export function LinkDecisionDialog({ linkId, status, busy, reason, onReasonChange, onDecide }: {
  linkId: string;
  status: string;
  busy: boolean;
  reason: string;
  onReasonChange: (value: string) => void;
  onDecide: (decision: Decision) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [decision, setDecision] = useState<Decision>("confirm");
  const actions: Decision[] = status === "suspected_link" ? ["confirm", "reject"] : ["remove"];

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {actions.map((action) => (
          <button
            key={action}
            type="button"
            disabled={busy}
            onClick={() => {
              setDecision(action);
              dialog.current?.showModal();
            }}
            className={action === "confirm" ? primaryButton : `${dangerButton} ${disabledStyle}`}
          >
            {actionLabels[action]}
          </button>
        ))}
      </div>
      <dialog
        ref={dialog}
        aria-labelledby={`decision-title-${linkId}`}
        className="fixed left-1/2 top-1/2 m-0 h-fit max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-line bg-surface p-5 text-ink-900 shadow-xl backdrop:bg-black/40 sm:p-6"
      >
        <h3 id={`decision-title-${linkId}`} className="mb-4 text-xl font-bold text-plum-900">{actionLabels[decision]}</h3>
        <label className="block text-sm font-semibold">
          Lý do quyết định (bắt buộc, ít nhất 5 ký tự)
          <textarea
            value={reason}
            onChange={(event) => onReasonChange(event.target.value)}
            maxLength={500}
            rows={2}
            aria-describedby={`decision-count-${linkId}`}
            className={`mt-2 block min-h-24 w-full rounded-xl border border-line p-3 text-sm font-normal ${colorTransition} ${controlFocus}`}
          />
        </label>
        <p id={`decision-count-${linkId}`} className="mt-1 text-right text-xs tabular-nums text-ink-600">{reason.length}/500 ký tự</p>
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={() => dialog.current?.close()} className={secondaryButton}>Hủy</button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              dialog.current?.close();
              onDecide(decision);
            }}
            className={decision === "confirm" ? primaryButton : `${dangerButton} ${disabledStyle}`}
          >
            {actionLabels[decision]}
          </button>
        </div>
      </dialog>
    </div>
  );
}
