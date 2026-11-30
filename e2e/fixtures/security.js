// Loaded before any fixture module so CSP violations are recorded from the start.
window.__violations = [];
document.addEventListener("securitypolicyviolation", (event) => {
  window.__violations.push({
    directive: event.violatedDirective,
    blockedURI: event.blockedURI,
    sample: event.sample ?? "",
  });
});
