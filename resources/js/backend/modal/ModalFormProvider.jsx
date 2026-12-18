import React, { useEffect, useState } from "react";

import { DynamicFormModal } from "./DynamicFormModal";

let modalSetter = null;

export function registerFormModal(setter) {
    modalSetter = setter;
}

export function openFormModal(config) {
    if (!modalSetter) {
        console.error("ModalProvider not mounted");
        return Promise.resolve(false);
    }

    return new Promise(resolve => {
        modalSetter(p => ({
        ...p,
        modalOpen: true,
        loading: false,
        isFetching: false,
        inputValues: {},
        initialData: {},
        fields: [],
        maxWidth: undefined,
        formClassName: undefined,
        formColumns: 1,
        description: undefined,
        onValuesChange: undefined,
        beforeFields: undefined,
        promiseResolver: resolve,
        ...config,
        }));
    });
}

export function ModalFormProvider() {
    const [modalFormContent, setModalFormContent] = useState({
        modalOpen: false,
    });

    useEffect(() => {
        registerFormModal(setModalFormContent);
    }, []);

    const submitModalForm = async (data) => {
        if (modalFormContent.loading) return;

        setModalFormContent(p => ({ ...p, loading: true }));

        try {
            const result = await modalFormContent.onSubmit?.(data);

            modalFormContent.promiseResolver?.(true);

            setModalFormContent(p => ({
            ...p,
            modalOpen: false,
            loading: false,
            }));

            return result;
        } catch (err) {
            modalFormContent.promiseResolver?.(false);

            setModalFormContent(p => ({ ...p, loading: false }));
            throw err;
        }
    };

    const closeModal = () => {
        modalFormContent.promiseResolver?.(false);

        setModalFormContent(p => ({
            ...p,
            modalOpen: false,
            loading: false,
        }));
    };

    if(!modalFormContent.modalOpen) return null;

    return (
        <DynamicFormModal
        modalFormContent={modalFormContent}
        setModalFormContent={setModalFormContent}
        submitModalForm={submitModalForm}
        closeModal={closeModal}
        isFetching={modalFormContent.isFetching}
        />
    );
}

//usage:
// const createMenuModal = () => {
//     openFormModal({
//         mode: "create",
//         name: "Create A Page",
//         fields: [ { name: "name", label: "Page Name", type: "text", placeholder: "Enter page name", required: true, }, ],
//         onSubmit: submitModalForm,
//     });
// };

// <button onClick={createMenuModal} className="bg-blue-600 text-white"> + Create a page  </button>
