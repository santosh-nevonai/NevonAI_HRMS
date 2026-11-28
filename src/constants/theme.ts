export const THEME_KEY = 'nevon-hrms-theme';

/**
 * Runs inline in <head> before first paint so the page never flashes the wrong theme.
 * Keep it dependency-free: it is serialised into the HTML as a string.
 */
export const themeBootScript = `(function(){try{var p=localStorage.getItem('${THEME_KEY}');if(p!=='light'&&p!=='dark')p='system';var d=p==='dark'||(p==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);var r=document.documentElement;r.dataset.theme=d?'dark':'light';r.dataset.themePreference=p;}catch(e){}})();`;
