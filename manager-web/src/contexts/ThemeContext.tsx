import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

/**
 * 可用主题：
 * - classic 经典深色——原有工作台风格
 * - game    游戏面板——玻璃拟态、彩色渐变、大圆角
 * - compact 紧凑专业——高信息密度、直角边界、高对比（适合长时间运维）
 */
export type ThemeName = 'classic' | 'game' | 'compact';

export const THEMES: Array<{
  id: ThemeName;
  name: string;
  description: string;
  traits: string[];
}> = [
  {
    id: 'classic',
    name: '经典深色',
    description: '熟悉的工作台布局，颜色柔和',
    traits: ['标准间距', '柔和卡片', '绿色强调'],
  },
  {
    id: 'game',
    name: '游戏面板',
    description: '玻璃拟态与彩色渐变的游戏风格',
    traits: ['大圆角', '毛玻璃', '金色强调', '四色按钮'],
  },
  {
    id: 'compact',
    name: '紧凑专业',
    description: '高信息密度、直角边界、高对比',
    traits: ['紧凑间距', '直角卡片', '青色强调', '等宽数字'],
  },
];

const STORAGE_KEY = 'unturned-manager-theme';
const MOTION_KEY = 'unturned-manager-motion';

interface ThemeContextValue {
  theme: ThemeName;
  setTheme: (theme: ThemeName) => void;
  /** 是否启用界面动效（关闭后所有过渡/加载动画即时完成） */
  motion: boolean;
  setMotion: (enabled: boolean) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function isThemeName(value: string | null): value is ThemeName {
  return value === 'classic' || value === 'game' || value === 'compact';
}

function readInitialTheme(): ThemeName {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return isThemeName(saved) ? saved : 'classic';
  } catch {
    return 'classic';
  }
}

function readInitialMotion(): boolean {
  try {
    const saved = localStorage.getItem(MOTION_KEY);
    if (saved === 'off') return false;
    if (saved === 'on') return true;
  } catch {
    // 隐私模式下 localStorage 不可读，回退到系统偏好
  }
  return !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** 主题 Provider——把主题与动效偏好写到 html 属性，CSS 据此切换；持久化到 localStorage。 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeName>(readInitialTheme);
  const [motion, setMotionState] = useState<boolean>(readInitialMotion);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // 隐私模式下 localStorage 不可写，主题仍在本次会话生效
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.dataset.motion = motion ? 'on' : 'off';
    try {
      localStorage.setItem(MOTION_KEY, motion ? 'on' : 'off');
    } catch {
      // 同上
    }
  }, [motion]);

  const setTheme = useCallback((next: ThemeName) => {
    setThemeState(isThemeName(next) ? next : 'classic');
  }, []);

  const setMotion = useCallback((enabled: boolean) => {
    setMotionState(enabled);
  }, []);

  const value = useMemo(
    () => ({ theme, setTheme, motion, setMotion }),
    [theme, setTheme, motion, setMotion],
  );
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
    motion: true,
    setMotion: (enabled) => {
      document.documentElement.dataset.motion = enabled ? 'on' : 'off';
    },
  };
}
