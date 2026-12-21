const offers = [
  ["Free", "₹0", "$0", "Local editing, project history and ZIP export."],
  ["Starter", "₹19", "$0.49", "For a first website with a small AI allowance."],
  ["Pro", "₹79", "$1.99", "For creators managing several sites."],
  ["Business", "₹199", "$4.99", "For larger projects and higher AI limits."],
];
const currencyReady = fetch("/api/region", { cache: "no-store" })
  .then((r) => (r.ok ? r.json() : {}))
  .catch(() => ({}))
  .then(({ country }) => {
    const india =
      country === "IN" ||
      (!country &&
        ["Asia/Kolkata", "Asia/Calcutta"].includes(
          Intl.DateTimeFormat().resolvedOptions().timeZone,
        ));
    const pricing = { unit: india ? "INR" : "USD", index: india ? 1 : 2 };
    const root = document.getElementById("regional");
    if (root) {
      root.innerHTML = offerCards(pricing);
      document.getElementById("region").textContent =
        "MONTHLY PLANS / " + pricing.unit;
    }
    return pricing;
  });
function offerCards({ index }) {
  return offers
    .map(
      ([name, , , description], i) =>
        "<section><small>" +
        name +
        " · " +
        (i ? "Coming later" : "Available") +
        "</small><h3>" +
        offers[i][index] +
        "</h3><p>" +
        description +
        "</p>" +
        (i?'<button type=button disabled>Billing paused</button>':document.getElementById("regional")?'<a class=cta href="/studio">Start free →</a>':'<button data-sq="close">Continue with Free</button>')+"</section>").join("")+ '<p id=billing-status role=status></p>'
}
