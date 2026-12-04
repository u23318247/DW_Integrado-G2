export const environment = {
    production: false,
    apiBaseUrl: '/api',
    googleClientId: '321720668991-72gsi4k488kh1bp37nngrikesuccch9c.apps.googleusercontent.com',
    defaultCurrency: 'PEN' as const,
    defaultExchangeRate: 3.75,
    storageKeys: {
        wishlist: 'llama_wishlist_ids',
        currency: 'llama_currency',
        cart: 'llama_cart',
    },
    payu: {
        merchantId: '508029',
        accountId: '512323',
        sandboxUrl: 'https://sandbox.checkout.payulatam.com/ppp-web-gateway-payu/',
        productionUrl: 'https://checkout.payulatam.com/ppp-web-gateway-payu/',
        currency: 'PEN' as const,
        testMode: true,
    },
    yapePlin: {
        qrBaseUrl: 'https://api.qrserver.com/v1/create-qr-code/',
        qrSize: 300,
        pollingIntervalMs: 3000,
        pollingMaxAttempts: 100,
    },
};