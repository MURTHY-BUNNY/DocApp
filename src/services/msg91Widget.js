const SDK_URLS = [
  'https://verify.msg91.com/otp-provider.js',
  'https://verify.phone91.com/otp-provider.js',
];

let sdkLoadPromise;

function loadSdkScript() {
  if (typeof window.initSendOTP === 'function') return Promise.resolve();
  if (sdkLoadPromise) return sdkLoadPromise;

  sdkLoadPromise = new Promise((resolve, reject) => {
    const tryLoad = index => {
      if (index >= SDK_URLS.length) {
        reject(new Error('The MSG91 OTP service could not be loaded.'));
        return;
      }

      const script = document.createElement('script');
      script.src = SDK_URLS[index];
      script.async = true;
      script.onload = () => {
        if (typeof window.initSendOTP === 'function') resolve();
        else tryLoad(index + 1);
      };
      script.onerror = () => tryLoad(index + 1);
      document.head.appendChild(script);
    };

    tryLoad(0);
  }).catch(error => {
    sdkLoadPromise = undefined;
    throw error;
  });

  return sdkLoadPromise;
}

export async function initializeMsg91Widget(configuration) {
  await loadSdkScript();
  const instance = window.initSendOTP({
    ...configuration,
    exposeMethods: true,
  });

  if (!instance?.instanceId) {
    throw new Error('The MSG91 OTP widget could not be initialized.');
  }

  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    if (typeof window.getWidgetData === 'function' && window.getWidgetData()) {
      return instance.instanceId;
    }
    await new Promise(resolve => window.setTimeout(resolve, 100));
  }

  window.destroyOTPWidget?.(instance.instanceId);
  throw new Error('The MSG91 OTP widget did not become ready. Please try again.');
}

export function sendMsg91Otp(identifier, onSuccess, onFailure) {
  if (typeof window.sendOtp !== 'function') {
    throw new Error('The MSG91 OTP widget is not ready.');
  }
  return window.sendOtp(identifier, onSuccess, onFailure);
}

export function verifyMsg91Otp(otp) {
  if (typeof window.verifyOtp !== 'function') {
    throw new Error('The MSG91 OTP widget is not ready.');
  }
  return window.verifyOtp(otp);
}

export function retryMsg91Otp(onSuccess, onFailure) {
  if (typeof window.retryOtp !== 'function') {
    throw new Error('The MSG91 OTP widget is not ready.');
  }
  return window.retryOtp(null, onSuccess, onFailure);
}

export function destroyMsg91Widget(instanceId) {
  if (instanceId && typeof window.destroyOTPWidget === 'function') {
    window.destroyOTPWidget(instanceId);
  }
}
