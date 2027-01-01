import { useCallback, useEffect, useState } from 'react';
import type { AppRoute, SubjectDetailTab } from '../types/study';

const VALID_TABS: SubjectDetailTab[] = ['syllabus', 'editor', 'cheatsheet'];

export function parseHashToRoute(hash: string): AppRoute {
  const cleaned = hash.replace(/^#\/?/, '').trim();
  if (!cleaned) {
    return { page: 'dashboard' };
  }

  const parts = cleaned.split('/').filter(Boolean);
  const [root, second, third, fourth] = parts;

  if (root === 'subject' && second) {
    const tab: SubjectDetailTab =
      third && VALID_TABS.includes(third as SubjectDetailTab)
        ? (third as SubjectDetailTab)
        : 'syllabus';
    return {
      page: 'subject',
      subjectId: decodeURIComponent(second),
      tab,
      topicId: fourth ? decodeURIComponent(fourth) : undefined,
    };
  }

  if (root === 'schedule') {
    return { page: 'schedule' };
  }

  if (root === 'flashcards') {
    return {
      page: 'flashcards',
      subjectId: second ? decodeURIComponent(second) : undefined,
    };
  }

  if (root === 'analytics') {
    return { page: 'analytics' };
  }

  if (root === 'settings') {
    return { page: 'settings' };
  }

  return { page: 'dashboard' };
}

export function routeToHash(route: AppRoute): string {
  switch (route.page) {
    case 'dashboard':
      return '#/';
    case 'subject': {
      const base = `#/subject/${encodeURIComponent(route.subjectId)}/${route.tab}`;
      return route.topicId ? `${base}/${encodeURIComponent(route.topicId)}` : base;
    }
    case 'schedule':
      return '#/schedule';
    case 'flashcards':
      return route.subjectId
        ? `#/flashcards/${encodeURIComponent(route.subjectId)}`
        : '#/flashcards';
    case 'analytics':
      return '#/analytics';
    case 'settings':
      return '#/settings';
  }
}

export function useHashRoute() {
  const [route, setRoute] = useState<AppRoute>(() =>
    typeof window !== 'undefined' ? parseHashToRoute(window.location.hash) : { page: 'dashboard' }
  );

  useEffect(() => {
    const handleHashChange = () => {
      setRoute(parseHashToRoute(window.location.hash));
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const navigate = useCallback((nextRoute: AppRoute) => {
    const targetHash = routeToHash(nextRoute);
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    } else {
      setRoute(nextRoute);
    }
  }, []);

  return { route, navigate };
}
