import { useCallback, useEffect, useRef, useState, useMemo } from "react";

const MAX_HISTORY = 50;

export default function useUndoRedo(initialState) {
    const [state, setState] = useState(initialState);

    const historyRef = useRef([initialState]);
    const pointerRef = useRef(0);

    const initialize = useCallback((value) => {
        historyRef.current = [value];
        pointerRef.current = 0;
        setState(value);
    }, []);

    const set = useCallback((updater) => {
        const current = historyRef.current[pointerRef.current];
        const next = typeof updater === "function" ? updater(current) : updater;

        if (Object.is(next, current)) return;

        // remove redo history if any
        historyRef.current = historyRef.current.slice(0, pointerRef.current + 1);
        historyRef.current.push(next);
        pointerRef.current++;

        if (historyRef.current.length > MAX_HISTORY) {
            historyRef.current.shift();
            pointerRef.current--;
        }

        setState(next);
    }, []);

    const undo = useCallback(() => {
        if (pointerRef.current === 0) return;
        pointerRef.current--;
        setState(historyRef.current[pointerRef.current]);
    }, []);

    const redo = useCallback(() => {
        if (pointerRef.current >= historyRef.current.length - 1) return;
        pointerRef.current++;
        setState(historyRef.current[pointerRef.current]);
    }, []);

    useEffect(() => {
        const handler = (e) => {
            if (e.ctrlKey && e.key === "z" && !e.shiftKey) {
                e.preventDefault();
                undo();
            }

            if (e.ctrlKey && (e.key === "y" || (e.shiftKey && e.key === "Z"))) {
                e.preventDefault();
                redo();
            }
        };

        window.addEventListener("keydown", handler);
        return () => window.removeEventListener("keydown", handler);
    }, [undo, redo]);

    // Make canUndo/canRedo reactive
    const canUndo = useMemo(() => pointerRef.current > 0, [state]);
    const canRedo = useMemo(() => pointerRef.current < historyRef.current.length - 1, [state]);

    return {
        state,
        set,
        initialize,
        undo,
        redo,
        canUndo,
        canRedo,
    };
}
