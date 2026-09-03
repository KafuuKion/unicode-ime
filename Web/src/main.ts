import { messages } from './localization.js';
import { loadPreferences } from './state/preferences.js';
import { UnicodeImeApp } from './ui/app.js';

const root=document.querySelector<HTMLElement>('#app');
if(!root)throw new Error('Application root is missing.');
if(typeof Intl.Segmenter!=='function'){
  const locale=loadPreferences().locale;const ui=messages(locale).ui;document.documentElement.lang=locale;
  const main=document.createElement('main');main.className='unsupported';const heading=document.createElement('h1');heading.textContent=ui.unsupportedBrowser;const detail=document.createElement('p');detail.textContent=ui.unsupportedBrowserDetail;main.append(heading,detail);root.replaceChildren(main);
}else{
  const app=new UnicodeImeApp(root);
  if('serviceWorker' in navigator){
    window.addEventListener('load',()=>void navigator.serviceWorker.register('./service-worker.js',{updateViaCache:'none'}).then(registration=>app.attachServiceWorker(registration)).catch(()=>{/* The app remains fully usable without offline update checks. */}));
  }
}
