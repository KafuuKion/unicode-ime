import { UnicodeImeApp } from './ui/app.js';

const root=document.querySelector<HTMLElement>('#app');
if(!root)throw new Error('Application root is missing.');
if(typeof Intl.Segmenter!=='function'){
  root.innerHTML='<main class="unsupported"><h1>Unsupported Browser</h1><p>Unicode IME requires a current browser with Intl.Segmenter grapheme support.</p></main>';
}else{
  new UnicodeImeApp(root);
  if('serviceWorker' in navigator)window.addEventListener('load',()=>void navigator.serviceWorker.register('./service-worker.js'));
}
