import { nanoid } from "nanoid";
import { createContext, useContext, useState } from "react";

const BuilderContext = createContext();

export const useBuilder = () => useContext(BuilderContext);

export function BuilderProvider({ children }) {
    const [sections, setSections] = useState([]);
    const [selectedItem, setSelectedItem] = useState(null);

    const addSection = () => {
        setSections((prev) => [
            ...prev,
            {
                id: nanoid(),
                bgColor: "#ffffff",
                textColor: "#000000",
                columns: [
                    { id: nanoid(), widgets: [] },
                    { id: nanoid(), widgets: [] },
                ],
            },
        ]);
    };

    const addWidgetToColumn = (sectionId, columnId, widget) => {
        setSections((prev) =>
            prev.map((sec) =>
                sec.id === sectionId
                    ? {
                          ...sec,
                          columns: sec.columns.map((col) =>
                              col.id === columnId
                                  ? { ...col, widgets: [...col.widgets, widget] }
                                  : col
                          ),
                      }
                    : sec
            )
        );
    };

    const updateSection = (id, newData) => {
        setSections((prev) => prev.map((s) => (s.id === id ? { ...s, ...newData } : s)));
    };

    const deleteSection = (id) => {
        setSections((prev) => prev.filter((s) => s.id !== id));
    };

    return (
        <BuilderContext.Provider
            value={{
                sections,
                setSections,
                selectedItem,
                setSelectedItem,
                addSection,
                addWidgetToColumn,
                updateSection,
                deleteSection,
            }}
        >
            {children}
        </BuilderContext.Provider>
    );
}
