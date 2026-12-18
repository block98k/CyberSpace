const pocketTankNotice = require('./third-party/pocket-tank-license');
App({
  globalData: { openSourceNotices: [pocketTankNotice] },
  onLaunch() {}
});
