// A local stand-in for the public PeerJS service, so the dice-phone checks can run two real WebRTC peers offline.
const { PeerServer } = require('peer');
PeerServer({ port: 9123, path: '/', host: '127.0.0.1' }, () => console.log('peer server up'));
