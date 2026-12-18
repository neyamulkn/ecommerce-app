"use client";

import { useCallback, useState } from "react";

/**
 * Custom hook to manage the state of a Confirmation Modal.
 * Returns an 'openModal' function to trigger the UI and 'modalProps'
 * to be spread directly onto the ConfirmModal component.
 */
export function useConfirmModal() {
    const [isOpen, setIsOpen] = useState(false);
    const [payload, setPayload] = useState(null);

    /* Open the modal by passing in the configuration data */
    const openModal = useCallback((data) => {
        setPayload(data);
        setIsOpen(true);
    }, []);

    /* Internal close function — resets state */
    const close = useCallback(() => {
        setIsOpen(false);
        setPayload(null);
    }, []);

    /* Logic to prepare props for the <ConfirmModal /> component */
    const modalProps = {
        isOpen,
        variant: payload?.variant ?? "primary",
        title: payload?.title ?? "",
        message: payload?.message ?? "",
        confirmLabel: payload?.confirmLabel,
        onConfirm: () => {
            if (payload?.onConfirm) {
                payload.onConfirm();
            }
            close();
        },
        onCancel: close,
    };

    return { openModal, modalProps };
}
