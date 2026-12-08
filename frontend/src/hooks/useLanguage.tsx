import React, { createContext, useContext, useState } from 'react';

export type AppLanguage = 'en' | 'hi';

interface LanguageContextValue {
  lang: AppLanguage;
  isHi: boolean;
  setLang: (lang: AppLanguage) => void;
  toggleLang: () => void;
}

const STORAGE_KEY = 'servicetrack_office_lang';

const LanguageContext = createContext<LanguageContextValue | undefined>(undefined);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<AppLanguage>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      return saved === 'hi' ? 'hi' : 'en';
    } catch {
      return 'en';
    }
  });

  const setLang = (next: AppLanguage) => {
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const toggleLang = () => setLang(lang === 'en' ? 'hi' : 'en');

  return (
    <LanguageContext.Provider value={{ lang, isHi: lang === 'hi', setLang, toggleLang }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = (): LanguageContextValue => {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    return {
      lang: 'en',
      isHi: false,
      setLang: () => {},
      toggleLang: () => {},
    };
  }
  return ctx;
};
