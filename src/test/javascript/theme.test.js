/*
 * TODO-231: light/dark theme toggle.
 *
 * The theme lives in data-theme on <html> and in CSS variables; the choice is kept in
 * localStorage under "ops-theme". With nothing stored, the OS preference
 * (prefers-color-scheme) decides.
 */
const fs = require('fs');
const path = require('path');
const { loadApp, readIndexHtml } = require('./setup/loadApp');

const STATIC_DIR = path.resolve(__dirname, '../../main/resources/static');
const THEME_KEY = 'ops-theme';

/**
 * Stub the OS colour-scheme preference. Returns { setDark(bool) } to simulate the OS
 * switching later; every listener registered on the query is told about the change.
 */
function stubOsTheme(dark) {
  const listeners = [];
  const os = { dark };
  window.matchMedia = jest.fn((query) => {
    const isDarkQuery = query === '(prefers-color-scheme: dark)';
    return {
      get matches() { return isDarkQuery && os.dark; },
      media: query,
      onchange: null,
      addListener(fn) { if (isDarkQuery) listeners.push(fn); },
      removeListener() {},
      addEventListener(type, fn) { if (isDarkQuery && type === 'change') listeners.push(fn); },
      removeEventListener() {},
      dispatchEvent() { return false; }
    };
  });
  return {
    setDark(value) {
      os.dark = value;
      listeners.forEach((fn) => fn({ matches: value, media: '(prefers-color-scheme: dark)' }));
    }
  };
}

function click(document, id) {
  document.getElementById(id).dispatchEvent(new window.Event('click', { bubbles: true }));
}

function theme(document) {
  return document.documentElement.getAttribute('data-theme');
}

beforeEach(() => {
  window.localStorage.clear();
  delete window.matchMedia;
});

afterEach(() => {
  jest.restoreAllMocks();
  delete window.matchMedia;
});

describe('theme default', () => {
  test('is light when nothing is stored and matchMedia is unavailable', async () => {
    const { document } = await loadApp();
    expect(theme(document)).toBe('light');
  });

  test('is light when nothing is stored and the OS prefers light', async () => {
    stubOsTheme(false);
    const { document } = await loadApp();
    expect(theme(document)).toBe('light');
  });

  test('follows the OS when nothing is stored and the OS prefers dark', async () => {
    stubOsTheme(true);
    const { document } = await loadApp();
    expect(theme(document)).toBe('dark');
  });
});

describe('theme persistence (AC-3)', () => {
  test('a stored dark theme wins over an OS that prefers light', async () => {
    stubOsTheme(false);
    window.localStorage.setItem(THEME_KEY, 'dark');
    const { document } = await loadApp();
    expect(theme(document)).toBe('dark');
  });

  test('a stored light theme wins over an OS that prefers dark', async () => {
    stubOsTheme(true);
    window.localStorage.setItem(THEME_KEY, 'light');
    const { document } = await loadApp();
    expect(theme(document)).toBe('light');
  });

  test('an invalid stored value is ignored in favour of the OS setting', async () => {
    stubOsTheme(true);
    window.localStorage.setItem(THEME_KEY, 'purple');
    const { document } = await loadApp();
    expect(theme(document)).toBe('dark');
  });

  test('clicking the toggle stores the new theme', async () => {
    const { document } = await loadApp();
    click(document, 'theme-toggle');
    expect(window.localStorage.getItem(THEME_KEY)).toBe('dark');
    click(document, 'theme-toggle');
    expect(window.localStorage.getItem(THEME_KEY)).toBe('light');
  });

  test('the toggle still works for the session when localStorage throws', async () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied'); });
    const { document } = await loadApp();
    expect(theme(document)).toBe('light');
    click(document, 'theme-toggle');
    expect(theme(document)).toBe('dark');
  });
});

describe('theme toggle (AC-1)', () => {
  test('clicking switches light to dark and back on <html>', async () => {
    const { document } = await loadApp();
    expect(theme(document)).toBe('light');
    click(document, 'theme-toggle');
    expect(theme(document)).toBe('dark');
    click(document, 'theme-toggle');
    expect(theme(document)).toBe('light');
  });

  test('the label names the theme you will get, without a contradictory aria-pressed', async () => {
    const { document } = await loadApp();
    const button = document.getElementById('theme-toggle');
    expect(button.textContent).toBe('Dark theme');
    click(document, 'theme-toggle');
    expect(button.textContent).toBe('Light theme');
    expect(button.hasAttribute('aria-pressed')).toBe(false);
  });

  test('the theme is applied and the toggle wired before the API answers', () => {
    const html = readIndexHtml();
    document.body.innerHTML = html.match(/<body>([\s\S]*)<\/body>/)[1].replace(/<script[^>]*><\/script>/g, '');
    document.documentElement.removeAttribute('data-theme');
    jest.resetModules();
    const mod = require(path.join(STATIC_DIR, 'app.js'));
    mod.initApp(document, () => new Promise(() => {})); // the API never answers
    expect(theme(document)).toBe('light');
    click(document, 'theme-toggle');
    expect(theme(document)).toBe('dark');
  });

  test('works even when the API is unreachable', async () => {
    const { document } = await loadApp({ failing: ['/api/health'] });
    click(document, 'theme-toggle');
    expect(theme(document)).toBe('dark');
  });

  test('is in the header', async () => {
    const { document } = await loadApp();
    const button = document.getElementById('theme-toggle');
    expect(document.getElementById('app-header').contains(button)).toBe(true);
    expect(button.getAttribute('type')).toBe('button');
  });
});

describe('following changes after load', () => {
  test('follows the OS switching to dark and back when nothing is stored', async () => {
    const os = stubOsTheme(false);
    const { document } = await loadApp();
    expect(theme(document)).toBe('light');
    os.setDark(true);
    expect(theme(document)).toBe('dark');
    os.setDark(false);
    expect(theme(document)).toBe('light');
  });

  test('ignores OS changes once the user has picked a theme', async () => {
    const os = stubOsTheme(false);
    const { document } = await loadApp();
    click(document, 'theme-toggle');
    expect(theme(document)).toBe('dark');
    os.setDark(false);
    expect(theme(document)).toBe('dark');
  });

  test('follows a theme change made in another tab', async () => {
    const { document } = await loadApp();
    expect(theme(document)).toBe('light');
    window.dispatchEvent(new window.StorageEvent('storage', { key: THEME_KEY, newValue: 'dark' }));
    expect(theme(document)).toBe('dark');
    expect(document.getElementById('theme-toggle').textContent).toBe('Light theme');
  });

  test('ignores storage events for other keys and invalid values', async () => {
    const { document } = await loadApp();
    window.dispatchEvent(new window.StorageEvent('storage', { key: 'something-else', newValue: 'dark' }));
    expect(theme(document)).toBe('light');
    window.dispatchEvent(new window.StorageEvent('storage', { key: THEME_KEY, newValue: 'purple' }));
    expect(theme(document)).toBe('light');
  });
});

describe('the early theme script in <head> (no flash of light theme)', () => {
  const headScript = () => {
    const match = readIndexHtml().match(/<head>[\s\S]*?<script>([\s\S]*?)<\/script>[\s\S]*?<\/head>/);
    expect(match).not.toBeNull();
    return match[1];
  };
  const runHeadScript = () => {
    document.documentElement.removeAttribute('data-theme');
    new Function(headScript())(); // eslint-disable-line no-new-func
  };

  test('runs before the stylesheet is linked', () => {
    const head = readIndexHtml().match(/<head>([\s\S]*?)<\/head>/)[1];
    expect(head.indexOf('<script>')).toBeGreaterThanOrEqual(0);
    expect(head.indexOf('<script>')).toBeLessThan(head.indexOf('style.css'));
  });

  test('applies a stored dark theme', () => {
    stubOsTheme(false);
    window.localStorage.setItem(THEME_KEY, 'dark');
    runHeadScript();
    expect(theme(document)).toBe('dark');
  });

  test('follows the OS when nothing valid is stored', () => {
    stubOsTheme(true);
    window.localStorage.setItem(THEME_KEY, 'purple');
    runHeadScript();
    expect(theme(document)).toBe('dark');
  });

  test('falls back to light without matchMedia or storage', () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
    expect(runHeadScript).not.toThrow();
    expect(theme(document)).toBe('light');
  });

  test('uses the same storage key as app.js', () => {
    const app = fs.readFileSync(path.join(STATIC_DIR, 'app.js'), 'utf8');
    expect(app).toContain(`THEME_KEY = '${THEME_KEY}'`);
    expect(headScript()).toContain(`'${THEME_KEY}'`);
  });
});

describe('colours live only in CSS (AC-2)', () => {
  test('rendered chart elements carry no inline colour', async () => {
    const { document } = await loadApp();
    for (const id of ['chart-on-time', 'chart-tickets']) {
      const svg = document.getElementById(id);
      expect(svg.children.length).toBeGreaterThan(0);
      for (const el of svg.querySelectorAll('*')) {
        expect(el.hasAttribute('fill')).toBe(false);
        expect(el.hasAttribute('stroke')).toBe(false);
        expect(el.hasAttribute('style')).toBe(false);
      }
    }
  });

  test('app.js contains no colour literals', () => {
    const source = fs.readFileSync(path.join(STATIC_DIR, 'app.js'), 'utf8');
    expect(source).not.toMatch(/#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?\b|rgba?\(|hsla?\(/);
  });

  describe('style.css', () => {
    const css = fs.readFileSync(path.join(STATIC_DIR, 'style.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
      selector: m[1].trim(),
      body: m[2]
    }));
    const isThemeBlock = (r) => r.selector.includes(':root');
    const varNames = (r) => [...r.body.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]).sort();
    const HEX = /#[0-9a-fA-F]{3,8}\b/;

    test('defines a light and a dark theme block', () => {
      expect(rules.some((r) => isThemeBlock(r) && r.selector.includes('data-theme="light"'))).toBe(true);
      expect(rules.some((r) => isThemeBlock(r) && r.selector.includes('data-theme="dark"'))).toBe(true);
    });

    test('has no hex colour outside the theme variable blocks', () => {
      const offenders = rules.filter((r) => !isThemeBlock(r) && HEX.test(r.body)).map((r) => r.selector);
      expect(offenders).toEqual([]);
    });

    test('both themes define the same variables and a color-scheme', () => {
      const light = rules.find((r) => r.selector.includes('data-theme="light"'));
      const dark = rules.find((r) => r.selector.includes('data-theme="dark"'));
      expect(varNames(light).length).toBeGreaterThan(0);
      expect(varNames(dark)).toEqual(varNames(light));
      expect(light.body).toMatch(/color-scheme:\s*light/);
      expect(dark.body).toMatch(/color-scheme:\s*dark/);
    });

    test('the chart bars, labels and values use theme variables', () => {
      for (const sel of ['.chart-svg .bar', '.chart-svg .bar.warn', '.chart-svg .bar-label', '.chart-svg .bar-value']) {
        const rule = rules.find((r) => r.selector === sel);
        expect(rule).toBeDefined();
        expect(rule.body).toMatch(/fill:\s*var\(--/);
      }
    });
  });
});
