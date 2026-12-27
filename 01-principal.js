
/* PeerJS com carregamento tolerante a falhas: tenta vários CDNs em sequência */
window.__peerjsLoading = null;
function mpLoadPeerJS(){
  if(typeof Peer !== 'undefined') return Promise.resolve(true);
  if(window.__peerjsLoading) return window.__peerjsLoading;
  const urls = [
    'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js',
    'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js',
    'https://cdnjs.cloudflare.com/ajax/libs/peerjs/1.5.4/peerjs.min.js'
  ];
  window.__peerjsLoading = new Promise(resolve => {
    let i = 0;
    const next = () => {
      if(typeof Peer !== 'undefined') return resolve(true);
      if(i >= urls.length){ window.__peerjsLoading = null; return resolve(false); }
      const s = document.createElement('script');
      s.src = urls[i++];
      s.onload = () => (typeof Peer !== 'undefined') ? resolve(true) : next();
      s.onerror = () => { s.remove(); next(); };
      document.head.appendChild(s);
    };
    next();
  });
  return window.__peerjsLoading;
}
mpLoadPeerJS();
