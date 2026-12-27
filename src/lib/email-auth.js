import { loadAuthSdk } from './auth-sdk.js';
import { rememberAuthReturn } from './auth-return.js';

const SIGNED_IN_KEY = 'llb1:auth:signed-in';
// Remembers only that this browser holds an account, so an outage can be reported honestly
// even when the SDK cannot start. It carries no identity.
const ACCOUNT_KEY = 'llb1:auth:has-account';

/**
 * Tell other tabs about a finished login through storage, not BroadcastChannel. A tab receives
 * storage changes in the order they were written, so the account is readable when this arrives.
 * Restarting MSAL any earlier makes it delete the account list it cannot yet see.
 */
function storageSignInSignal() {
  return {
    announce: () => window.localStorage.setItem(SIGNED_IN_KEY, `${Date.now()}:${Math.random()}`),
    subscribe(listener) {
      const receive = ({ key, newValue }) => {
        if (key === SIGNED_IN_KEY && newValue) listener();
      };
      window.addEventListener('storage', receive);
      return () => window.removeEventListener('storage', receive);
    },
  };
}

/** MSAL owns the shared browser cache; application events carry no credentials or owner claims. */
export function createEmailAuth({
  fetchImpl = (...args) => fetch(...args),
  sdk = loadAuthSdk,
  location = () => window.location,
  returnStorage = () => window.sessionStorage,
  channel = () => (window.BroadcastChannel ? new window.BroadcastChannel('llb1:auth') : null),
  signInSignal = storageSignInSignal,
  accountStorage = () => window.localStorage,
} = {}) {
  let initialization;
  let client;
  let config;
  let session;
  let generation = 0;
  let locallySignedOut = false;
  let msal;
  let knownAccountId = null;
  const listeners = new Set();
  let crossTab;
  let signInEvents;
  let unsubscribeSignIn;
  let callbackId;
  let verificationFailed = false;

  function rememberAccount(present) {
    try {
      if (present) accountStorage().setItem(ACCOUNT_KEY, '1');
      else accountStorage().removeItem(ACCOUNT_KEY);
    } catch {
      // Blocked storage only loses the outage warning.
    }
  }

  function hasRememberedAccount() {
    try {
      return accountStorage().getItem(ACCOUNT_KEY) === '1';
    } catch {
      return false;
    }
  }

  function notify(reason) {
    for (const listener of listeners) {
      try {
        listener({ reason });
      } catch {
        // A view failure must never prevent logout or other views from invalidating.
      }
    }
  }

  function invalidate(reason) {
    generation++;
    session = null;
    if (reason === 'signed-out') rememberAccount(false);
    notify(reason);
  }

  /** Every view rechecks once when verification works again, even for an unchanged account. */
  function verified(result) {
    rememberAccount(result.status === 'authenticated');
    if (verificationFailed) {
      verificationFailed = false;
      notify('verified');
    }
    return result;
  }

  function unverified(status, hasAccount) {
    verificationFailed = true;
    const user = currentSessionUser();
    return !user && hasAccount ? { status, user, unverified: true } : { status, user };
  }

  function refreshClient(reason) {
    client.removeEventCallback?.(callbackId);
    client = null;
    initialization = null;
    invalidate(reason);
  }

  function accountChanged(eventType) {
    if (!client) return;
    const accountId = client.getActiveAccount()?.homeAccountId || null;
    if (accountId === knownAccountId) {
      if (accountId && eventType === msal.EventType?.LOGIN_SUCCESS) {
        locallySignedOut = false;
        refreshClient('refresh');
      }
      return;
    }
    knownAccountId = accountId;
    locallySignedOut = !accountId;
    // MSAL imports cross-tab encrypted entries asynchronously. A fresh initialized
    // instance reads the complete cache before token lookup can prune missing entries.
    if (accountId) refreshClient('account-changed');
    else invalidate('signed-out');
  }

  function connectEvents() {
    knownAccountId = client.getActiveAccount()?.homeAccountId || null;
    const eventTypes = msal.EventType || {};
    callbackId = client.addEventCallback?.((event) => {
      if (
        [
          eventTypes.LOGIN_SUCCESS,
          eventTypes.LOGOUT_SUCCESS,
          eventTypes.ACTIVE_ACCOUNT_CHANGED,
        ].includes(event.eventType) &&
        // A signed-out tab hears of another tab's login before the account is readable here,
        // and looking it up then deletes it. The stored sign-in signal covers that case.
        (knownAccountId || event.eventType === eventTypes.LOGOUT_SUCCESS)
      )
        accountChanged(event.eventType);
    });
    try {
      crossTab?.close?.();
      crossTab = channel();
      crossTab?.addEventListener('message', ({ data }) => {
        if (data === 'signed-out') {
          locallySignedOut = true;
          invalidate('signed-out');
        }
      });
    } catch {
      // SDK events and focus reconciliation remain available if messaging is blocked.
    }
    try {
      unsubscribeSignIn?.();
      signInEvents = signInSignal();
      unsubscribeSignIn = signInEvents.subscribe(() => {
        const epoch = generation;
        void initialization
          ?.then((initialized) => {
            if (generation !== epoch || client !== initialized) return;
            locallySignedOut = false;
            refreshClient('account-changed');
          })
          .catch(() => {});
      });
    } catch {
      // Without the signal, focus reconciliation still picks up the new account.
    }
  }

  async function initialize() {
    if (!initialization) {
      initialization = (async () => {
        const response = await fetchImpl('/api/authConfig', { cache: 'no-store' });
        if (!response.ok) throw new Error('Authentication unavailable');
        config = await response.json();
        const redirectUri = new URL(config.redirectPath, location().origin).href;
        if (
          new URL(redirectUri).origin !== location().origin ||
          config.redirectPath !== '/auth-probe.html'
        ) {
          throw new Error('Invalid callback');
        }
        msal = await sdk();
        const initializingClient = new msal.PublicClientApplication({
          auth: {
            clientId: config.clientId,
            authority: config.authority,
            knownAuthorities: config.knownAuthorities,
            redirectUri,
          },
          cache: { cacheLocation: 'localStorage' },
        });
        // Two first-open tabs must not generate competing SDK cache-encryption cookies.
        if (globalThis.navigator?.locks) {
          await navigator.locks.request('llb1:auth-cache', () => initializingClient.initialize());
        } else await initializingClient.initialize();
        const result = await initializingClient.handleRedirectPromise({
          navigateToLoginRequestUrl: false,
        });
        const accounts = initializingClient.getAllAccounts();
        const account =
          result?.account ||
          initializingClient.getActiveAccount() ||
          (accounts.length === 1 ? accounts[0] : null);
        if (
          account &&
          initializingClient.getActiveAccount()?.homeAccountId !== account.homeAccountId
        )
          initializingClient.setActiveAccount(account);
        // Focus and page restoration may reconcile while the SDK cache is still opening.
        client = initializingClient;
        connectEvents();
        if (result?.account) {
          // Other tabs can receive MSAL events before the redirect cache is complete.
          try {
            signInEvents?.announce();
          } catch {
            // SDK events and focus reconciliation still apply.
          }
        }
        return client;
      })().catch((error) => {
        initialization = null;
        throw error;
      });
    }
    return initialization;
  }

  function isInteractionRequired(error) {
    if (!client) return false;
    return Boolean(
      msal?.InteractionRequiredAuthError && error instanceof msal.InteractionRequiredAuthError,
    );
  }

  async function tokenFor(account, epoch) {
    if (!account) throw new Error('Sign-in required');
    const result = await client.acquireTokenSilent({
      scopes: [config.scope],
      account,
      // Full-page callbacks do not implement MSAL's popup/iframe bridge.
      cacheLookupPolicy: msal.CacheLookupPolicy.AccessTokenAndRefreshToken,
    });
    if (
      epoch !== generation ||
      client.getActiveAccount()?.homeAccountId !== account.homeAccountId
    ) {
      throw new Error('Account changed');
    }
    return result.accessToken;
  }

  function currentSessionUser() {
    return session && client.getActiveAccount()?.homeAccountId === session.account.homeAccountId
      ? session.user
      : null;
  }

  async function getCurrentUser() {
    const epoch = generation;
    try {
      await initialize();
      if (locallySignedOut || epoch !== generation) return { status: 'anonymous', user: null };
      const account = client.getActiveAccount();
      if (!account) {
        session = null;
        return verified({ status: 'anonymous', user: null });
      }
      const token = await tokenFor(account, epoch);
      const response = await fetchImpl('/api/authSession', {
        cache: 'no-store',
        headers: { 'X-Latvian-Authorization': `Bearer ${token}` },
      });
      if (
        epoch !== generation ||
        client.getActiveAccount()?.homeAccountId !== account.homeAccountId
      )
        return { status: 'anonymous', user: null };
      if (!response.ok) return unverified(response.status === 401 ? 'reauth' : 'unavailable', true);
      const payload = await response.json();
      if (
        epoch !== generation ||
        client.getActiveAccount()?.homeAccountId !== account.homeAccountId
      )
        return { status: 'anonymous', user: null };
      if (!/^extid:[a-f0-9]{64}$/.test(payload?.userId || '')) throw new Error('Invalid session');
      const user = { userId: payload.userId };
      session = { account, user };
      return verified({ status: 'authenticated', user });
    } catch (error) {
      if (epoch !== generation) return { status: 'anonymous', user: null };
      return unverified(
        isInteractionRequired(error) ? 'reauth' : 'unavailable',
        client ? Boolean(client.getActiveAccount()) : hasRememberedAccount(),
      );
    }
  }

  async function getAccessToken(ownerKey) {
    if (!session || session.user.userId !== ownerKey) throw new Error('Sign-in required');
    return tokenFor(session.account, generation);
  }

  async function signIn() {
    await initialize();
    rememberAuthReturn(location().pathname, returnStorage());
    locallySignedOut = false;
    invalidate('signing-in');
    try {
      await client.loginRedirect({ scopes: [config.scope], prompt: 'login' });
    } catch (error) {
      invalidate('refresh');
      throw error;
    }
  }

  async function signOut() {
    const account = client?.getActiveAccount();
    const hint = account?.loginHint || account?.idTokenClaims?.login_hint;
    const logoutHint = typeof hint === 'string' && hint ? hint : undefined;
    locallySignedOut = true;
    invalidate('signed-out');
    try {
      crossTab?.postMessage('signed-out');
    } catch {
      // The SDK still propagates cache/account removal to other tabs.
    }
    if (!client) return;
    try {
      rememberAuthReturn(location().pathname, returnStorage());
      // Clear all app accounts so refresh cannot silently select a different cached learner.
      await client.logoutRedirect({
        logoutHint,
        postLogoutRedirectUri: new URL('/auth-probe.html', location().origin).href,
      });
    } catch (error) {
      await client.clearCache();
      throw error;
    }
  }

  /** Subscribers invalidate account views synchronously, then reverify identity for a new account. */
  function onAuthChange(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  return {
    initialize,
    getCurrentUser,
    getAccessToken,
    signIn,
    signOut,
    isInteractionRequired,
    onAuthChange,
    reconcileAccount: () => {
      if (client) accountChanged();
    },
  };
}

const auth = createEmailAuth();
export const initializeAuth = auth.initialize;
export const getCurrentUser = auth.getCurrentUser;
export const getAccessToken = auth.getAccessToken;
export const signIn = auth.signIn;
export const signOut = auth.signOut;
export const isInteractionRequired = auth.isInteractionRequired;
export const onAuthChange = auth.onAuthChange;
export const reconcileAccount = auth.reconcileAccount;
