// Capacitor configuration for compiling this app into an Android APK
// Run: npm run build && npm install @capacitor/core @capacitor/cli @capacitor/android && npx cap add android && npx cap sync android
const config = {
  appId: 'com.ecomresearch.pro',
  appName: 'EcomResearch Pro',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    // When running APK against a remote backend API, set your hosted API URL here:
    // url: 'https://your-api-domain.com',
    cleartext: true,
  },
  android: {
    allowMixedContent: true,
    captureInput: true,
  },
};

export default config;
