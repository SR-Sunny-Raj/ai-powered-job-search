export type AppShellViewer =
  | {
      kind: 'guest';
    }
  | {
      kind: 'authenticated';
      userName: string;
      userEmail: string;
    };
