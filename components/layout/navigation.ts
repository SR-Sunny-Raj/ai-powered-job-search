import {
  Bookmark,
  Building2,
  FileText,
  LayoutDashboard,
  Mail,
  Search,
  SlidersHorizontal,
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
    title: 'Job Preferences',
    href: '/job-preferences',
    icon: SlidersHorizontal,
    description:
      'Configure the roles, skills, locations, and work modes used in your job search.',
  },
  {
    title: 'Resume',
    href: '/resume',
    icon: FileText,
    description: 'Upload and manage the private resume used for job matching.',
  },
  {
    title: 'Search Jobs',
    href: '/search-jobs',
    icon: Search,
    description: 'Search across your selected career portals.',
  },
  {
    title: 'Saved Jobs',
    href: '/saved-jobs',
    icon: Bookmark,
    description: 'Review and manage the job opportunities you saved.',
  },
  {
    title: 'Mailing Preference',
    href: '/mailing-preferences',
    icon: Mail,
    description: 'Configure job alert delivery preferences.',
  },
];
