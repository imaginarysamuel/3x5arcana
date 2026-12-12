// The site's newsletter form (see _includes/subscribe-form.html).
// Sends the address to the Brevo sign-up form in the background and says thanks in place.
// If the background send can't run, the form posts normally (into a new tab).
(function () {
  document.querySelectorAll("form[data-subscribe]").forEach(function (form) {
    var status = form.querySelector(".subscribe-status");
    var button = form.querySelector("button[type=submit]");

    form.addEventListener("submit", function (e) {
      if (!window.fetch || !window.FormData) return; // let the browser post it
      e.preventDefault();
      var data = new FormData(form);
      if (data.get("email_address_check")) return; // a bot
      button.disabled = true;
      status.textContent = "Sending…";
      status.className = "subscribe-status";

      var url = form.action + (form.action.indexOf("?") < 0 ? "?" : "&") + "isAjax=1";
      fetch(url, { method: "POST", body: data })
        .then(function (r) { return r.json(); })
        .then(function (res) {
          if (res && res.success === false) throw new Error((res.errors && res.errors.message) || "refused");
          done();
        })
        .catch(function () {
          // Brevo may not let this page read its answer. Send it blind instead.
          fetch(form.action, { method: "POST", body: new FormData(form), mode: "no-cors" })
            .then(done, failed);
        });
    });

    function done() {
      form.classList.add("is-done");
      status.textContent = "Thanks! Check your inbox: if a confirmation email comes, click its link to finish.";
      if (typeof gtag === "function") gtag("event", "subscribe_signup", { form_location: location.pathname });
    }

    function failed() {
      button.disabled = false;
      status.className = "subscribe-status is-error";
      status.textContent = "That didn't go through. Check the address and try again.";
    }
  });
})();
