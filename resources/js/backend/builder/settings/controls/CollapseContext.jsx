// contexts/CollapseContext.jsx
import { createContext, useContext, useState } from "react";

const CollapseContext = createContext(null);

export const CollapseProvider = ({ children }) => {
  const [groups, setGroups] = useState({});

  const toggleGroup = (key, defaultOpen) => {
    setGroups(prev => ({
      ...prev,
      [key]: !(prev[key] ?? defaultOpen),
    }));
  };

  const getGroupState = (key, defaultOpen) => {
    return groups[key] ?? defaultOpen;
  };

  const setGroupOpen = (key, open = true) => {
    setGroups(prev => ({
      ...prev,
      [key]: open,
    }));
  };

  return (
    <CollapseContext.Provider value={{ toggleGroup, getGroupState, setGroupOpen }}>
      {children}
    </CollapseContext.Provider>
  );
};

export const useCollapse = () => useContext(CollapseContext);
