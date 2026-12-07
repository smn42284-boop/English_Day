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
  return (
    <div className="thrive-decorations" aria-hidden="true">
      <span className="decor-item decor-leaf-tl" />
      <span className="decor-item decor-petal-tr" />
      <span className="decor-item decor-ring-tr" />
      <svg className="decor-item decor-sparkle-tl" viewBox="0 0 24 24" fill="currentColor"><path d="M12 1.5 14.3 9.7 22.5 12 14.3 14.3 12 22.5 9.7 14.3 1.5 12 9.7 9.7Z" /></svg>
      <svg className="decor-item decor-wave-tr" viewBox="0 0 180 48" fill="none"><path d="M6 34C36 8 68 42 104 20C132 3 156 14 174 28" stroke="currentColor" strokeWidth="6" strokeLinecap="round" /></svg>
      <span className="decor-item decor-dot-mid-l" />
      <span className="decor-item decor-leaf-mid-r" />
      <svg className="decor-item decor-sparkle-mid-r" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2 14 10 22 12 14 14 12 22 10 14 2 12 10 10Z" /></svg>
      <span className="decor-item decor-circle-mid-l" />
      <span className="decor-item decor-curve-bl" />
      <span className="decor-item decor-petal-br" />
      <svg className="decor-item decor-sparkle-br" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2 14.2 9.8 22 12 14.2 14.2 12 22 9.8 14.2 2 12 9.8 9.8Z" /></svg>
      <span className="decor-item decor-dot-br" />
    </div>
  );
}