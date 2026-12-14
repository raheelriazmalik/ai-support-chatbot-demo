/**
 * Drop-in support widget. Add to any website (Shopify, WordPress, Webflow...):
 *
 *   <script src="https://YOUR-DEPLOYMENT.vercel.app/widget.js" async></script>
 *
 * Optional attributes: data-color="#2f5d50" data-label="Need help?"
 * The chat runs in an iframe, so it can't clash with the host site's CSS or JS.
 */
(function () {
  if (window.__supportWidgetLoaded) return;
  window.__supportWidgetLoaded = true;

  var script = document.currentScript;
  var origin = new URL(script.src).origin;
  var color = script.getAttribute("data-color") || "#2f5d50";
  var label = script.getAttribute("data-label") || "Need help?";
  var open = false;
  var frame = null;

  var style = document.createElement("style");
  style.textContent =
    ".sw-btn{position:fixed;bottom:20px;right:20px;z-index:2147483646;display:flex;align-items:center;gap:8px;height:56px;padding:0 20px 0 16px;border:0;border-radius:999px;background:" +
    color +
    ";color:#fff;font:600 14px/1 system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.2);cursor:pointer;transition:transform .15s}" +
    ".sw-btn:hover{transform:scale(1.05)}" +
    ".sw-frame{position:fixed;bottom:92px;right:20px;z-index:2147483647;width:400px;height:min(640px,calc(100vh - 120px));border:1px solid #e7e5e4;border-radius:16px;box-shadow:0 20px 50px rgba(0,0,0,.25);background:#fff;transition:opacity .15s,transform .15s}" +
    ".sw-hidden{opacity:0;transform:translateY(12px);pointer-events:none}" +
    "@media (max-width:640px){.sw-frame{inset:0;width:100%;height:100%;border-radius:0;border:0}.sw-open .sw-btn{display:none}}";
  document.head.appendChild(style);

  var button = document.createElement("button");
  button.className = "sw-btn";
  button.setAttribute("aria-label", label);
  button.innerHTML =
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/></svg><span></span>';
  button.querySelector("span").textContent = label;
  document.body.appendChild(button);

  function toggle(next) {
    open = typeof next === "boolean" ? next : !open;
    if (open && !frame) {
      frame = document.createElement("iframe");
      frame.src = origin + "/embed";
      frame.title = "Customer support chat";
      frame.className = "sw-frame";
      frame.allow = "clipboard-write";
      document.body.appendChild(frame);
    }
    if (frame) frame.classList.toggle("sw-hidden", !open);
    document.documentElement.classList.toggle("sw-open", open);
    button.querySelector("span").textContent = open ? "Close" : label;
  }

  button.addEventListener("click", function () {
    toggle();
  });

  window.addEventListener("message", function (event) {
    if (event.origin === origin && event.data && event.data.type === "support-chat:close") toggle(false);
  });
})();
