import React, { createContext, useContext, useEffect, useState } from 'react';
import { AppLanguage, RU_TO_EN_EXACT, translateRussianToEnglish } from '../lib/i18n';

interface LanguageContextType {
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  toggleLanguage: () => void;
  t: (ruText: string, enOverride?: string) => string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

const STORAGE_KEY = 'app-language';

function readInitialLanguage(): AppLanguage {
  if (typeof window === 'undefined') return 'en';
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved === 'ru' || saved === 'en') return saved;
  return 'en';
}

const originalTextMap = new WeakMap<Text, string>();
const originalAttrMap = new WeakMap<Element, Record<string, string>>();
const TRANSLATABLE_ATTRS = ['placeholder', 'title', 'aria-label'] as const;

function shouldSkipElement(el: Element | null): boolean {
  if (!el) return true;
  const tag = el.tagName;
  if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'TEXTAREA') {
    return true;
  }
  return Boolean(el.closest('[data-no-i18n="true"]'));
}

function syncTextNode(node: Text, lang: AppLanguage) {
  const parent = node.parentElement;
  if (shouldSkipElement(parent)) return;

  const current = node.nodeValue || '';
  if (!current.trim()) return;

  if (lang === 'en') {
    const baseRu = originalTextMap.get(node) ?? current;
    const translated = translateRussianToEnglish(baseRu);
    if (translated !== baseRu) {
      if (!originalTextMap.has(node)) {
        originalTextMap.set(node, baseRu);
      }
      if (current !== translated) {
        node.nodeValue = translated;
      }
    }
  } else {
    const savedRu = originalTextMap.get(node);
    if (savedRu !== undefined && current !== savedRu) {
      node.nodeValue = savedRu;
    }
  }
}

function syncElementAttrs(el: Element, lang: AppLanguage) {
  if (shouldSkipElement(el)) return;
  let store = originalAttrMap.get(el);

  for (const attr of TRANSLATABLE_ATTRS) {
    const val = el.getAttribute(attr);
    if (!val) continue;

    if (lang === 'en') {
      const baseRu = store?.[attr] ?? val;
      const translated = translateRussianToEnglish(baseRu);
      if (translated !== baseRu) {
        if (!store) {
          store = {};
          originalAttrMap.set(el, store);
        }
        if (store[attr] === undefined) {
          store[attr] = baseRu;
        }
        if (val !== translated) {
          el.setAttribute(attr, translated);
        }
      }
    } else if (store?.[attr] !== undefined && val !== store[attr]) {
      el.setAttribute(attr, store[attr]);
    }
  }
}

function walkAndSync(root: Node, lang: AppLanguage) {
  if (root.nodeType === Node.TEXT_NODE) {
    syncTextNode(root as Text, lang);
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE) return;

  const rootEl = root as Element;
  if (shouldSkipElement(rootEl)) return;
  syncElementAttrs(rootEl, lang);

  const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  let current: Node | null = walker.nextNode();
  while (current) {
    if (current.nodeType === Node.TEXT_NODE) {
      syncTextNode(current as Text, lang);
    } else if (current.nodeType === Node.ELEMENT_NODE) {
      syncElementAttrs(current as Element, lang);
    }
    current = walker.nextNode();
  }
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>(readInitialLanguage);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, language);
    document.documentElement.lang = language;
    document.title =
      language === 'en'
        ? 'Snab-Expert — Construction Procurement System'
        : 'Снаб-Эксперт — Система управления снабжением';
  }, [language]);

  useEffect(() => {
    const target = document.getElementById('root') || document.body;
    if (!target) return;

    let isApplying = false;
    const applyToTree = (node: Node) => {
      if (isApplying) return;
      isApplying = true;
      try {
        walkAndSync(node, language);
      } finally {
        isApplying = false;
      }
    };

    applyToTree(target);

    if (language !== 'en') return;

    const observer = new MutationObserver((mutations) => {
      if (isApplying) return;
      isApplying = true;
      try {
        for (const m of mutations) {
          if (m.type === 'characterData' && m.target.nodeType === Node.TEXT_NODE) {
            const textNode = m.target as Text;
            const currentVal = textNode.nodeValue || '';
            const translated = translateRussianToEnglish(currentVal);
            if (translated !== currentVal) {
              originalTextMap.set(textNode, currentVal);
              textNode.nodeValue = translated;
            }
          } else if (m.type === 'attributes' && m.target.nodeType === Node.ELEMENT_NODE) {
            syncElementAttrs(m.target as Element, 'en');
          } else if (m.type === 'childList') {
            m.addedNodes.forEach((added) => walkAndSync(added, 'en'));
          }
        }
      } finally {
        isApplying = false;
      }
    });

    observer.observe(target, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['placeholder', 'title', 'aria-label'],
    });

    return () => observer.disconnect();
  }, [language]);

  const setLanguage = (lang: AppLanguage) => {
    setLanguageState(lang);
  };

  const toggleLanguage = () => {
    setLanguageState((prev) => (prev === 'en' ? 'ru' : 'en'));
  };

  const t = (ruText: string, enOverride?: string) => {
    if (language === 'ru') return ruText;
    if (enOverride !== undefined) return enOverride;
    return RU_TO_EN_EXACT[ruText] ?? translateRussianToEnglish(ruText);
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage, toggleLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}
