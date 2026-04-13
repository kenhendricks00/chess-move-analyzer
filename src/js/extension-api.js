(function initExtensionApi(global) {
  const browserApi =
    typeof global.browser !== "undefined" ? global.browser : global.chrome;

  if (!browserApi) {
    throw new Error("No browser extension API found.");
  }

  const isPromiseNative = typeof global.browser !== "undefined";

  function wrapMethod(context, methodName) {
    if (!context || typeof context[methodName] !== "function") {
      return () =>
        Promise.reject(
          new Error(`Extension API method unavailable: ${methodName}`)
        );
    }

    const method = context[methodName];

    if (isPromiseNative) {
      return method.bind(context);
    }

    return (...args) =>
      new Promise((resolve, reject) => {
        try {
          method.call(context, ...args, (result) => {
            const error = global.chrome?.runtime?.lastError;
            if (error) {
              reject(new Error(error.message));
              return;
            }

            resolve(result);
          });
        } catch (error) {
          reject(error);
        }
      });
  }

  global.extensionAPI = {
    raw: browserApi,
    runtime: {
      getURL: browserApi.runtime.getURL.bind(browserApi.runtime),
      onMessage: browserApi.runtime.onMessage,
      sendMessage: wrapMethod(browserApi.runtime, "sendMessage"),
    },
    storage: {
      local: {
        get: wrapMethod(browserApi.storage.local, "get"),
        set: wrapMethod(browserApi.storage.local, "set"),
      },
    },
    tabs: {
      query: wrapMethod(browserApi.tabs, "query"),
      sendMessage: wrapMethod(browserApi.tabs, "sendMessage"),
    },
  };
})(globalThis);
