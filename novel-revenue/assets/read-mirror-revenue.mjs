const feedUrl = "https://luotuoruanjiangengx.oss-cn-beijing.aliyuncs.com/public/partnership-revenue-reporter/revenue.js";
const receivers = new WeakMap();
let sequence = 0;

Object.defineProperty(window, "PARTNERSHIP_REVENUE_LIVE", {
  configurable: true,
  set(payload) {
    // A timed-out script can still execute later. Only its own request may consume the result.
    receivers.get(document.currentScript)?.(payload);
  },
});

export function readMirrorRevenue() {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    const url = new URL(feedUrl);
    url.searchParams.set("v", `${Date.now()}-${++sequence}`);
    script.src = url.href;
    script.async = true;
    script.referrerPolicy = "no-referrer";

    let payload;
    receivers.set(script, value => { payload = value; });
    const finish = error => {
      clearTimeout(deadline);
      receivers.delete(script);
      script.onload = null;
      script.onerror = null;
      script.remove();
      if (error) reject(error);
      else resolve(payload);
    };
    const deadline = setTimeout(() => finish(new Error("Revenue feed timed out")), 15000);
    script.onload = () => finish(payload ? null : new Error("Revenue feed is empty"));
    script.onerror = () => finish(new Error("Revenue feed could not load"));
    document.head.appendChild(script);
  });
}
