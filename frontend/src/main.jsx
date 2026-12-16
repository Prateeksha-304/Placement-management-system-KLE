import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'

const initCapacitor = async () => {
  try {
    if (window.Capacitor?.isNativePlatform()) {
      const { StatusBar } = await import('@capacitor/status-bar');
      const { SplashScreen } = await import('@capacitor/splash-screen');

      await StatusBar.setBackgroundColor({ color: '#7f1d1d' });
      await StatusBar.setStyle({ style: 'LIGHT' });

      await SplashScreen.hide();
    }
  } catch (e) {
    console.log('Running in browser mode');
  }
};

initCapacitor();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
