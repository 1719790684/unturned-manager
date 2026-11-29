import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

/** 可用主题——classic 为面板原有深色风格，game 为参考游戏面板的玻璃拟态风格 */
export type ThemeName = 'classic' | 'game';

export const THEMES: Array<{ id: ThemeName; name: string; description: string }> = [
  { id: 'classic', name: '经典深色', description: '简洁清爽的深色工作台' },
  { id: 'game', name: '游戏面板', description: '玻璃拟态与彩色渐变的游戏风格' },
];

const STORAGE_KEY = 'unturned-manager-theme';

interface ThemeContextValue {
  theme: ThemeName;
  setTheme: (theme: ThemeName) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readInitialTheme(): ThemeName {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === 'game' ? 'game' : 'classic';
  } catch {
    return 'classic';
  }
}

/** 主题 Provider——把选择写到 html[data-theme]，CSS 变量据此切换；选择持久化到 localStorage。 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeName>(readInitialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // 隐私模式下 localStorage 不可写，主题仍在本次会话生效
    }
  }, [theme]);

  const setTheme = useCallback((next: ThemeName) => {
    setThemeState(next === 'game' ? 'game' : 'classic');
  }, []);

  const value = useMemo(() => ({ theme, setTheme }), [theme, setTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme 必须在 ThemeProvider 内使用');
  return ctx;
}

/**
 * 可选主题 hook——独立渲染（如单测）时无 Provider 也能工作。
 * 切换只在 Provider 内持久化；无 Provider 时仅更新 html 属性，不抛错。
 */
export function useOptionalTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (ctx) return ctx;
  return {
    theme: 'classic',
    setTheme: (next) => {
      document.documentElement.dataset.theme = next;
    },
  };
}
