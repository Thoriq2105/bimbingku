import { AlertTriangle, Loader2 } from 'lucide-react';
import { Modal } from './Modal';

interface ConfirmModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  loading?: boolean;
}

export function ConfirmModal({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Ya, Hapus Data',
  danger = true,
  loading = false,
}: ConfirmModalProps) {
  return (
    <Modal open={open} onClose={loading ? () => {} : onClose} title={title} size="sm">
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
              danger ? 'bg-error-container text-on-error-container' : 'bg-warning-container text-on-warning-container'
            }`}
          >
            <AlertTriangle className="w-5 h-5" />
          </div>
          <p className="font-body text-body-md text-on-surface leading-relaxed">{message}</p>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-outline-variant">
          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            className="px-4 py-2 rounded-sm bg-secondary text-on-secondary font-label text-label-md hover:bg-secondary-hover disabled:opacity-50 transition-colors duration-state-change"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-sm font-label text-label-md text-on-primary disabled:opacity-60 transition-colors duration-state-change ${
              danger ? 'bg-error hover:bg-red-800' : 'bg-primary hover:bg-primary-hover'
            }`}
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}
