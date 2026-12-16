import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.branchtutor.app',
  appName: 'Branch Tutor',
  webDir: 'public',
  server: {
    url: 'https://branch-tutor-app.vercel.app',
    cleartext: false,
    allowNavigation: ['branch-tutor-app.vercel.app'],
  },
  android: {
    allowMixedContent: false,
  },
};

export default config;
