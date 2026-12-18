import { useState } from "react";

import { Button } from "@backend/components/ui/button";
import { AppModal } from "@backend/modal/AppModal";

import { Input } from "../components/ui/input";

export function DynamicSimpleForm({ openModal, title, fields, onSubmit, onClose }) {
    const [modalData, setModalData] = useState({});

    return (
        <AppModal
            openModal={openModal}
            onClose={onClose}
            title={title}
            footer={
                <>
                    <Button variant="outline" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button onClick={() => onSubmit(modalData)}>Save</Button>
                </>
            }
        >
            {fields.map((field) => (
                <Input
                    key={field.name}
                    placeholder={field.label}
                    onChange={(e) => setModalData({ ...modalData, [field.name]: e.target.value })}
                />
            ))}
        </AppModal>
    );
}
