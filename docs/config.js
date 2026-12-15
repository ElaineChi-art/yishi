/* 一試通 設定（公開資訊，這裡不放任何鑰匙） */
window.YISHI_CONFIG = {
  // 序號驗證服務（Google Apps Script 網頁應用程式；只收 POST，見 gas/Code.js）
  LICENSE_API: 'https://script.google.com/macros/s/AKfycbwhwAL_1-xaNz-yNGOybXooeakbWhjX13621ocmFCpD9RxZ8L7j8GLhekdEL1cVgMJl/exec',
  // TODO（開好 Gumroad 商品後填入）：商品頁網址，例如 'https://你的帳號.gumroad.com/l/yishi'；留空時購買按鈕顯示「即將開放」
  BUY_URL: '',
  PRICE: 790,                 // 新台幣，一次付清
  SEASON: '116 年考季',
  SEASON_END: '2027-08-31',   // 授權使用至（須與 GAS 的 SEASON_END 一致）
  MAX_DEVICES: 3,
  DAILY_FREE: 10              // 免費版每天可練的非憲法題數
};
