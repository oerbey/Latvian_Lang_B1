import { getCurrentUser, onAuthChange, reconcileAccount, signIn, signOut } from './email-auth.js';

const fallback = {
  checking: 'Checking sign-in…',
  anonymous: 'Playing as guest',
  authenticated: 'Signed in',
  reauth: 'Sign in again to connect your account',
  unavailable: 'Account unavailable. You can keep playing.',
  signIn: 'Sign in / Create account',
  signOut: 'Sign out',
  progress: 'My Progress',
  home: 'Home',
  exercises: 'Exercises',
  menu: 'Menu',
  theme: 'Toggle dark mode',
  signInShort: 'Sign in',
  reauthShort: 'Sign in again',
  signInFailed: 'Sign-in could not start. Please try again.',
  signOutFailed: 'Signed out locally. Provider sign-out could not complete.',
};

/**
 * Mount one account view; its state comes only from verified authentication, never game storage.
 * `onStrings` receives the header's words now and whenever the page language changes.
 */
export function mountSiteAccount(container, onStrings = () => {}) {
  let strings = fallback;
  let generation = 0;
  let busy = false;
  let reauthRequested = false;
  let current = { status: 'checking', user: null };
  let message = '';
  const status = document.createElement('span');
  status.id = 'site-account-status';
  status.setAttribute('role', 'status');
  const login = document.createElement('button');
  login.type = 'button';
  login.id = 'site-sign-in';
  login.className = 'dp-account__button';
  // A phone header has room for the short label only; CSS shows one of the two.
  const longLabel = document.createElement('span');
  longLabel.className = 'dp-account__long';
  const shortLabel = document.createElement('span');
  shortLabel.className = 'dp-account__short';
  login.append(longLabel, shortLabel);
  const logout = document.createElement('button');
  logout.type = 'button';
  logout.id = 'site-sign-out';
  logout.className = 'dp-account__button';
  container.append(status, login, logout);

  function render() {
    container.dataset.authStatus = current.status;
    status.textContent = message || strings[current.status] || strings.unavailable;
    // The buttons already tell a guest from an account, so the line is seen only when it adds more.
    const needsAttention = Boolean(message) || current.status === 'reauth';
    status.className = `dp-account__status${needsAttention ? '' : ' visually-hidden'}`;
    longLabel.textContent = current.status === 'reauth' ? strings.reauthShort : strings.signIn;
    shortLabel.textContent =
      current.status === 'reauth' ? strings.reauthShort : strings.signInShort;
    logout.textContent = strings.signOut;
    login.hidden = current.status === 'authenticated';
    logout.hidden = !current.user;
    login.disabled = busy || current.status === 'checking';
    logout.disabled = busy;
  }

  async function check() {
    const epoch = ++generation;
    const result = await getCurrentUser();
    if (epoch !== generation) return;
    current =
      reauthRequested && result.status === 'authenticated'
        ? { ...result, status: 'reauth' }
        : result;
    message = '';
    render();
  }

  onAuthChange(({ reason }) => {
    generation++;
    reauthRequested = false;
    current = { status: reason === 'signed-out' ? 'anonymous' : 'checking', user: null };
    message = '';
    render();
    if (!['signed-out', 'signing-in'].includes(reason)) void check();
  });

  window.addEventListener('llb1:auth-required', () => {
    reauthRequested = true;
    if (current.user) {
      current = { ...current, status: 'reauth' };
      render();
    }
  });

  async function interact(action) {
    busy = true;
    render();
    try {
      await action();
    } catch {
      const epoch = ++generation;
      const result =
        action === signOut ? { status: 'anonymous', user: null } : await getCurrentUser();
      if (epoch !== generation) return;
      current = result;
      message = action === signOut ? strings.signOutFailed : strings.signInFailed;
    } finally {
      busy = false;
      render();
    }
  }
  login.addEventListener('click', () => void interact(signIn));
  logout.addEventListener('click', () => void interact(signOut));

  function refresh() {
    reconcileAccount();
    void check();
  }
  window.addEventListener('focus', refresh);
  window.addEventListener('pageshow', refresh);
  window.addEventListener('online', refresh);
  onStrings(strings);
  render();
  void check();

  let localeGeneration = 0;
  function loadStrings() {
    const epoch = ++localeGeneration;
    const language = document.documentElement.lang.split('-')[0];
    const locale = ['lv', 'ru'].includes(language) ? language : 'en';
    fetch(new URL(`../../i18n/${locale}.json`, import.meta.url))
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (epoch !== localeGeneration) return;
        strings = { ...fallback, ...data?.siteAccount };
        onStrings(strings);
        render();
      })
      .catch(() => {});
  }
  new MutationObserver(loadStrings).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['lang'],
  });
  loadStrings();
}
