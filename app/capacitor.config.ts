import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.example.app',
  appName: 'App',
  webDir: 'dist/app/browser',
  plugins: {
    SystemBars: { insetsHandling: 'native' },
    SplashScreen: { launchAutoHide: false },
  },
};

export default config;
