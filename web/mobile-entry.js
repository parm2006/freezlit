import {Capacitor,registerPlugin} from '@capacitor/core';

if(!Capacitor.isNativePlatform())throw Error('This build must run inside the installed Freezlit app.');
window.freezlitMobile=registerPlugin('Freezlit');
void import('./app.js');
