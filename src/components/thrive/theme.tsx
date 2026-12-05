import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';

type Theme = 'light' | 'dark';
const ThemeContext = createContext<{ theme: Theme; toggle: () => void } | null>(null);
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>('light');
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let preference: string | null = null;
    try { preference = localStorage.getItem('thrive-theme'); } catch { /* Preference storage may be unavailable. */ }
    setTheme(preference === 'dark' || (!preference && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light');
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready) return;
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.style.colorScheme = theme;
    try { localStorage.setItem('thrive-theme', theme); } catch { /* Theme remains usable without storage. */ }
  }, [theme, ready]);
  return <ThemeContext.Provider value={{ theme, toggle: () => setTheme(t => t === 'light' ? 'dark' : 'light') }}>{children}</ThemeContext.Provider>;
}
export function ThemeToggle() {
  const context = useContext(ThemeContext);
  if (!context) return null;
  const label = `Switch to ${context.theme === 'light' ? 'dark' : 'light'} mode`;
  return <Button variant="ghost" size="icon" aria-label={label} title={label} onClick={context.toggle}>{context.theme === 'light' ? <Moon /> : <Sun />}</Button>;
}
export function DecorativeBackground() {
  return <div className="thrive-decorations" aria-hidden="true"><span className="decor-leaf" /><span className="decor-petal" /><span className="decor-curve" /></div>;
}