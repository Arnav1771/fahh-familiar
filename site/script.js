/* Fahh Familiar landing page. Small vanilla JS: theme toggle, copy buttons, one entrance. */

(function () {
  var html = document.documentElement;
  var toggle = document.getElementById("theme-toggle");
  function read() { try { return localStorage.getItem("fahh-familiar-theme"); } catch (e) { return null; } }
  function write(v) { try { localStorage.setItem("fahh-familiar-theme", v); } catch (e) { /* storage blocked: keep going */ } }
  var stored = read();
  var prefersDark = window.matchMedia("(prefers-color-scheme: dark)");

  function setTheme(dark) {
    html.setAttribute("data-theme", dark ? "dark" : "light");
    write(dark ? "dark" : "light");
    toggle.textContent = dark ? "☀️" : "🌙";
    toggle.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
  }

  if (stored === "dark" || (stored === null && prefersDark.matches)) {
    setTheme(true);
  } else {
    setTheme(false);
  }

  toggle.addEventListener("click", function () {
    var dark = html.getAttribute("data-theme") !== "dark";
    setTheme(dark);
  });

  prefersDark.addEventListener("change", function (event) {
    if (read() === null) {
      setTheme(event.matches);
    }
  });

  // Copy buttons for install commands, with a plain-text fallback.
  document.querySelectorAll(".copy-button").forEach(function (button) {
    var code = document.getElementById(button.getAttribute("data-target"));
    var text = code.textContent;

    if (navigator.clipboard && navigator.clipboard.writeText) {
      button.textContent = "Copy";
      button.addEventListener("click", function () {
        navigator.clipboard.writeText(text).then(
          function () {
            button.textContent = "Copied!";
            setTimeout(function () { button.textContent = "Copy"; }, 2000);
          },
          function () { showFallback(button); }
        );
      });
    } else {
      showFallback(button);
    }
  });

  function showFallback(button) {
    button.textContent = "Copy (select the code above)";
    button.addEventListener("click", function () {
      var selection = window.getSelection();
      selection.removeAllRanges();
      var range = document.createRange();
      range.selectNodeContents(document.getElementById(button.getAttribute("data-target")));
      selection.addRange(range);
    });
  }

  // One entrance moment: the hero block only, once.
  window.addEventListener("load", function () {
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () {
        html.setAttribute("data-entrance", "done");
      });
    });
  });
})();
