import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.flexup.app',
  appName: 'FlexUp',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#0a0f1c',
  },
  ios: {
    backgroundColor: '#0a0f1c',
  },
};

export default config;
