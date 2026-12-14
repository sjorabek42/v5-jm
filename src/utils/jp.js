// React loyihasidagi utils.js yoki bevosita komponent ichida
export  const JoraApp = {
  sendNativeCommand: (action, payload = {}) => {
    if (window.JoraBridge) {
      window.JoraBridge.postMessage(JSON.stringify({ action, payload }));
    } else {
      console.warn("Bu kod ilova ichida emas, oddiy brauzerda ishlayapti");
    }
  },
  
  exitApp: () => JoraApp.sendNativeCommand('APP_EXIT'),
  lockApp: () => JoraApp.sendNativeCommand('APP_LOCK', { isLocked: true }),
  toggleFlash: (status) => JoraApp.sendNativeCommand('FLASH_LIGHT', { status }),
  setVolume: (level) => JoraApp.sendNativeCommand('SET_VOLUME', { level }), // 0 - 100
  showNotification: (title, body) => JoraApp.sendNativeCommand('SHOW_NOTIFICATION', { title, body })
};

// Ishlatilishi (masalan tugma bosilganda):
// <button onClick={() => JoraApp.toggleFlash(true)}>Chiroqni yoqish</button>
