import React, { createContext, useState, useEffect } from 'react';

const ThemeContext = createContext();

export const ThemeProvider = ({ children }) => {
  const [theme, setTheme] = useState(localStorage.getItem('theme') || 'auto');
  const [resolvedTheme, setResolvedTheme] = useState('light');

  useEffect(() => {
    const applyTheme = () => {
      let currentTheme = theme;

      if (theme === 'auto') {
        const hour = new Date().getHours();
        // Day is 6 AM to 6 PM (18:00)
        currentTheme = (hour >= 6 && hour < 18) ? 'light' : 'dark';
      }

      setResolvedTheme(currentTheme);
      document.documentElement.setAttribute('data-theme', currentTheme);
    };

    applyTheme();

    // If auto, check every minute to update if time changes across boundary
    let interval;
    if (theme === 'auto') {
        interval = setInterval(applyTheme, 60000);
    }

    localStorage.setItem('theme', theme);

    return () => {
        if (interval) clearInterval(interval);
    };
  }, [theme]);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, resolvedTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};

export default ThemeContext;
