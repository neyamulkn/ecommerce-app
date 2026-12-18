import { useCallback, useRef, useState, useMemo } from "react";

const MAX_HISTORY = 50;

export default function useUndoRedo(initialState) {
    const [state, setState] = useState(initialState);

    const activeKeyRef = useRef(null);
    const historyRef = useRef({});

    const ensureGroup = (key, initial) => {
        if (!historyRef.current[key]) {
            historyRef.current[key] = {
                stack: [initial],
                pointer: 0,
            };
        }
    };

    const setActiveKey = useCallback((key, initialState = null) => {
        activeKeyRef.current = key;

        ensureGroup(key, initialState ?? state);

        const group = historyRef.current[key];
        setState(group.stack[group.pointer]);
    }, [state]);

    const set = useCallback((next) => {
        const key = activeKeyRef.current;
        if (!key) return;

        ensureGroup(key, state);
        const group = historyRef.current[key];

        const current = group.stack[group.pointer];
        const value = typeof next === "function" ? next(current) : next;

        if (value === current) return;

        // remove redo history (fast)
        group.stack.length = group.pointer + 1;
        group.stack.push(value);

        if (group.stack.length > MAX_HISTORY) {
            group.stack.shift();
        } else {
            group.pointer++;
        }

        setState(value);
    }, [state]);

    const undo = useCallback(() => {
        const key = activeKeyRef.current;
        const group = historyRef.current[key];
        if (!group || group.pointer === 0) return;

        group.pointer--;
        setState(group.stack[group.pointer]);
    }, []);

    const redo = useCallback(() => {
        const key = activeKeyRef.current;
        const group = historyRef.current[key];
        if (!group || group.pointer >= group.stack.length - 1) return;

        group.pointer++;
        setState(group.stack[group.pointer]);
    }, []);

    //canUndo / canRedo (computed safely)
    const canUndo = useMemo(() => {
        const key = activeKeyRef.current;
        const group = historyRef.current[key];
        return !!group && group.pointer > 0;
    }, [state]);

    const canRedo = useMemo(() => {
        const key = activeKeyRef.current;
        const group = historyRef.current[key];
        return !!group && group.pointer < group.stack.length - 1;
    }, [state]);

    return {
        state,
        set,
        undo,
        redo,
        canUndo,
        canRedo,
        setActiveKey,
    };
}

//hook usage call in other components
// const {
//   state: menuState,
//   set: setMenuState,
//   undo,
//   redo,
//   setActiveKey,
// } = useGroupedUndoRedo({
//   menuItems: [],
//   location: "",
//   settings: {},
// });


// // load menu from API
// useEffect(() => {
//     if (!menuId) return;

//     fetch(`/api/menu/${menuId}`)
//         .then(res => res.json())
//         .then(data => {
//             // one history per menu
//             setActiveKey(menuId, data);
//         });
// }, [menuId]);


// useEffect(() => {
//   if (menu_id) {
//     setActiveKey(menu_id);
//     setEditor(prev => ({
//     ...prev,
//     menuItems: updatedItems,
//     }));
//   }
// }, [menu_id]);

//  // OPTIONAL: per item undo
//     useEffect(() => {
//         if (!menuId || !selectedItemId) return;
//         setActiveKey(`${menuId}:${selectedItemId}`);
//     }, [selectedItemId]);

//     // update menu items
//     const updateMenuItems = (items) => {
//         setEditor({
//             ...editor,
//             menuItems: items,
//         });
//     };

//     // update settings
//     const updateSettings = (settings) => {
//         setEditor({
//             ...editor,
//             settings: {
//                 ...editor.settings,
//                 ...settings,
//             },
//         });
//     };
// //https://chatgpt.com/c/696a309c-b4f0-832c-b651-3ed22c688cf0
