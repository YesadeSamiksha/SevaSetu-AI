(function () {
  "use strict";

  if (window.__SEVASETU_WIDGET_LOADED__) return;
  window.__SEVASETU_WIDGET_LOADED__ = true;

  var script =
    document.currentScript ||
    document.querySelector('script[src*="widget.js"]');

  function resolveDefaultWidgetUrl() {
    if (script && script.src) {
      try {
        var parsed = new URL(script.src, window.location.href);
        return parsed.origin + "/widget";
      } catch (_err) {
        // fall through
      }
    }
    return "http://localhost:3000/widget";
  }

  var widgetUrl =
    (script && script.getAttribute("data-widget-url")) ||
    resolveDefaultWidgetUrl();
  var widgetTitle =
    (script && script.getAttribute("data-title")) || "Seva Setu AI Support";
  var position =
    (script && script.getAttribute("data-position")) === "left"
      ? "left"
      : "right";

  var sideProp = position === "left" ? "left: 20px;" : "right: 20px;";
  var originProp = position === "left" ? "bottom left" : "bottom right";

  var style = document.createElement("style");
  style.id = "sevasetu-widget-styles";
  style.textContent = [
    "#sevasetu-widget-launcher {",
    "  position: fixed;",
    "  bottom: 20px;",
    "  " + sideProp,
    "  z-index: 2147483001;",
    "  width: 58px;",
    "  height: 58px;",
    "  border-radius: 9999px;",
    "  border: none;",
    "  background: #3157D5;",
    "  color: #FFFFFF;",
    "  display: inline-flex;",
    "  align-items: center;",
    "  justify-content: center;",
    "  cursor: pointer;",
    "  box-shadow: 0 10px 28px rgba(49, 87, 213, 0.36), 0 2px 8px rgba(23, 32, 51, 0.14);",
    "  transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1), background-color 140ms ease, box-shadow 180ms ease;",
    "}",
    "#sevasetu-widget-launcher:hover {",
    "  background: #2646B3;",
    "  transform: translateY(-2px) scale(1.03);",
    "}",
    "#sevasetu-widget-launcher:focus-visible {",
    "  outline: 3px solid rgba(49, 87, 213, 0.4);",
    "  outline-offset: 3px;",
    "}",
    "#sevasetu-widget-launcher::before {",
    "  content: '';",
    "  position: absolute;",
    "  inset: -4px;",
    "  border-radius: 9999px;",
    "  border: 2px solid rgba(49, 87, 213, 0.42);",
    "  animation: sevasetu-launcher-pulse 2.2s cubic-bezier(0.22, 1, 0.36, 1) infinite;",
    "  pointer-events: none;",
    "}",
    "#sevasetu-widget-launcher[data-open='true']::before {",
    "  display: none;",
    "}",
    "#sevasetu-widget-panel {",
    "  position: fixed;",
    "  bottom: 90px;",
    "  " + sideProp,
    "  z-index: 2147483000;",
    "  width: min(410px, calc(100vw - 24px));",
    "  height: min(640px, calc(100vh - 116px));",
    "  border-radius: 14px;",
    "  border: 1px solid #E5EAF1;",
    "  background: #FFFFFF;",
    "  box-shadow: 0 22px 54px rgba(23, 32, 51, 0.2), 0 4px 14px rgba(23, 32, 51, 0.08);",
    "  overflow: hidden;",
    "  opacity: 0;",
    "  transform: translateY(18px) scale(0.96);",
    "  transform-origin: " + originProp + ";",
    "  pointer-events: none;",
    "  visibility: hidden;",
    "  transition: opacity 220ms cubic-bezier(0.22, 1, 0.36, 1), transform 240ms cubic-bezier(0.22, 1, 0.36, 1), visibility 220ms;",
    "}",
    "#sevasetu-widget-panel[data-open='true'] {",
    "  opacity: 1;",
    "  transform: translateY(0) scale(1);",
    "  pointer-events: auto;",
    "  visibility: visible;",
    "}",
    "#sevasetu-widget-iframe {",
    "  width: 100%;",
    "  height: 100%;",
    "  border: 0;",
    "  display: block;",
    "  background: #F8FAFC;",
    "}",
    "@keyframes sevasetu-launcher-pulse {",
    "  0% { transform: scale(0.96); opacity: 0.7; }",
    "  100% { transform: scale(1.38); opacity: 0; }",
    "}",
    "@media (max-width: 520px) {",
    "  #sevasetu-widget-panel {",
    "    inset: 0;",
    "    width: 100vw;",
    "    height: 100dvh;",
    "    border-radius: 0;",
    "    border: none;",
    "    bottom: 0;",
    "    left: 0;",
    "    right: 0;",
    "  }",
    "  #sevasetu-widget-launcher[data-open='true'] {",
    "    top: 12px;",
    "    bottom: auto;",
    "    right: 12px;",
    "    left: auto;",
    "    width: 38px;",
    "    height: 38px;",
    "    background: #172033;",
    "    box-shadow: 0 4px 12px rgba(23, 32, 51, 0.25);",
    "  }",
    "}",
    "@media (prefers-reduced-motion: reduce) {",
    "  #sevasetu-widget-launcher,",
    "  #sevasetu-widget-panel {",
    "    transition: none !important;",
    "  }",
    "  #sevasetu-widget-launcher::before {",
    "    animation: none !important;",
    "  }",
    "}",
  ].join("\n");

  var CHAT_ICON_SVG =
    '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>' +
    '<path d="M8 10h8"></path>' +
    '<path d="M8 13h5"></path>' +
    "</svg>";

  var CLOSE_ICON_SVG =
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<line x1="18" y1="6" x2="6" y2="18"></line>' +
    '<line x1="6" y1="6" x2="18" y2="18"></line>' +
    "</svg>";

  var isOpen = false;
  var iframeLoaded = false;

  var panel = document.createElement("div");
  panel.id = "sevasetu-widget-panel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "false");
  panel.setAttribute("aria-label", widgetTitle);
  panel.setAttribute("data-open", "false");

  var iframe = document.createElement("iframe");
  iframe.id = "sevasetu-widget-iframe";
  iframe.title = widgetTitle;
  iframe.setAttribute("allow", "microphone; clipboard-write");
  iframe.setAttribute("loading", "lazy");
  panel.appendChild(iframe);

  var launcher = document.createElement("button");
  launcher.id = "sevasetu-widget-launcher";
  launcher.type = "button";
  launcher.setAttribute("aria-label", "Open " + widgetTitle);
  launcher.setAttribute("aria-expanded", "false");
  launcher.setAttribute("aria-controls", "sevasetu-widget-panel");
  launcher.setAttribute("data-open", "false");
  launcher.innerHTML = CHAT_ICON_SVG;

  function setOpen(nextOpen) {
    isOpen = Boolean(nextOpen);
    if (isOpen && !iframeLoaded) {
      iframe.src = widgetUrl;
      iframeLoaded = true;
    }
    panel.setAttribute("data-open", isOpen ? "true" : "false");
    launcher.setAttribute("data-open", isOpen ? "true" : "false");
    launcher.setAttribute("aria-expanded", isOpen ? "true" : "false");
    launcher.setAttribute(
      "aria-label",
      (isOpen ? "Close " : "Open ") + widgetTitle
    );
    launcher.innerHTML = isOpen ? CLOSE_ICON_SVG : CHAT_ICON_SVG;
  }

  launcher.addEventListener("click", function () {
    setOpen(!isOpen);
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && isOpen) {
      setOpen(false);
      launcher.focus();
    }
  });

  function mount() {
    if (!document.getElementById("sevasetu-widget-styles")) {
      document.head.appendChild(style);
    }
    if (!document.getElementById("sevasetu-widget-panel")) {
      document.body.appendChild(panel);
    }
    if (!document.getElementById("sevasetu-widget-launcher")) {
      document.body.appendChild(launcher);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount, { once: true });
  } else {
    mount();
  }

  window.SevaSetuWidget = {
    open: function () {
      setOpen(true);
    },
    close: function () {
      setOpen(false);
    },
    toggle: function () {
      setOpen(!isOpen);
    },
  };
})();
