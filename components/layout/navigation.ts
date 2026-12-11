import {
  Bookmark,
  Building2,
  LayoutDashboard,
  Mail,
  Search,
  Settings,
  type LucideIcon,
} from 'lucide-react';

export type NavigationItem = {
  title: string;
  href?: string;
  icon: LucideIcon;
  description: string;
  soon?: boolean;
};

export const navigationItems: NavigationItem[] = [
  {
    title: 'Dashboard',
    href: '/dashboard',
    icon: LayoutDashboard,
    description:
      'Track your preferred portals, search setup, and recent opportunities.',
  },
  {
    title: 'Portals',
    href: '/portals',
    icon: Building2,
    description:
      'Manage the company career portals included in your job search.',
  },
  {
    title: 'Search Jobs',
    icon: Search,
    description: 'Search across your selected career portals.',
    soon: true,
  },
  {
    title: 'Saved Jobs',
    icon: Bookmark,
    description: 'Review opportunities you have saved.',
    soon: true,
  },
  {
    title: 'Mailing Preference',
    icon: Mail,
    description: 'Configure job alert delivery preferences.',
    soon: true,
  },
  {
    title: 'Settings',
    icon: Settings,
    description: 'Manage your account and workspace settings.',
    soon: true,
  },
];
