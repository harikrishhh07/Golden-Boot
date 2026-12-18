import { createContext, useContext } from 'react';

export type AppRoute =
  | '/'
  | '/parent'
  | '/tutor'
  | '/control-center'
  | '/control-center/pitch'
  | '/coach-assessment';

export interface RouterContextValue {
  route: AppRoute;
  navigate: (to: AppRoute) => void;
}

export const RouterContext = createContext<RouterContextValue | null>(null);

export function useRouter(): RouterContextValue {
  const ctx = useContext(RouterContext);
  if (!ctx) {
    throw new Error('useRouter must be used inside RouterProvider');
  }
  return ctx;
}
