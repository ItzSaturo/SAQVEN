const produce = [
  [
    "apple",
    "Red apples",
    "1 kg",
    18000,
    "Red_Apple.jpg",
    "Abhijit Tembhekar",
    "CC BY 2.0",
    "https://creativecommons.org/licenses/by/2.0/",
  ],
  ["banana", "Bananas", "6 pieces", 5500, "Banana-Single.jpg", "Evan-Amos"],
  ["orange", "Oranges", "1 kg", 12000, "Orange-Fruit-Pieces.jpg", "Evan-Amos"],
  ["tomato", "Tomatoes", "500 g", 3600, "Tomato_je.jpg", "Softeis"],
  [
    "carrot",
    "Carrots",
    "500 g",
    4200,
    "Carrots_with_stems.jpg",
    "USDA",
    "Public domain",
    "https://commons.wikimedia.org/wiki/File:Carrots_with_stems.jpg",
  ],
  [
    "broccoli",
    "Broccoli",
    "1 head",
    7500,
    "Broccoli_and_cross_section_edit.jpg",
    "Fir0002/Flagstaffotos",
    "GFDL 1.2 only",
    "https://www.gnu.org/licenses/old-licenses/fdl-1.2.html",
  ],
];
const isPhoto = (name) => produce.some(([key]) => key + ".jpg" === name);
function attribution(s) {
  const images = new Set([...s.home, ...s.more].map((b) => b.image));
  return produce
    .filter(([k]) => images.has(k + ".jpg"))
    .map(
      ([
        k,
        name,
        u,
        p,
        file,
        by,
        license = "CC BY-SA 3.0",
        url = "https://creativecommons.org/licenses/by-sa/3.0/",
      ]) =>
        name +
        " — " +
        by +
        " · " +
        license +
        " " +
        url +
        " · Original JPEG https://commons.wikimedia.org/wiki/File:" +
        file,
    )
    .join("\n");
}
function makeMarket(s) {
  s.cart = true;
  const hero = s.home[0];
  const products = produce.map(([key, title, unit, price], i) => ({
    ...hero,
    id: "item" + i,
    title,
    body: unit,
    button: "",
    link: "",
    price,
    image: key + ".jpg",
    alt: title,
  }));
  s.home = [hero, s.home[1], ...products];
  s.more = [s.more[0], ...structuredClone(products), s.more.at(-1)];
  s.more[0].body =
    "Browse the full selection. Prices are examples in Indian rupees.";
  s.more.at(-1).body = "Ask about availability before making plans for pickup.";
}
const marketCSS = `
.Grocery{background:#faf9f4;color:#143931}.Grocery header{background:#fffef9}
.Grocery .hero{min-height:340px;padding:5% 7%;background:#e3efc8;justify-content:center;position:relative;overflow:hidden}
.Grocery .hero h1{max-width:9em;font-size:clamp(52px,6.6vw,105px)}
.Grocery .hero:after{position:absolute;right:3%;top:3%;width:36%;height:94%;background:center/contain no-repeat var(--fruit);mix-blend-mode:multiply;pointer-events:none}
.Grocery .hero p{max-width:55%;font-size:17px}
.Grocery .hero.dark:after{display:none}
.Grocery .item{grid-column:span 1;background:#fff;color:#143931!important;padding:20px;display:flex;flex-direction:column;border-radius:19px;margin:9px;box-shadow:0 2px 9px #18392109;border:1px solid #14393118}
.Grocery .item.dark{color:white!important}.Grocery .item:before{display:none}
.Grocery .item img{position:relative;inset:auto;z-index:auto;object-fit:contain;height:175px;background:white;border-radius:12px;margin-bottom:14px}
.Grocery .item h2{font:600 21px system-ui;letter-spacing:-.03em}
.Grocery .item small{display:none}.Grocery .item p{margin:4px 0 14px;font-size:15px}
.Grocery .item .addItem{margin-top:auto;background:#164939;width:100%}
.Grocery .item b{margin-bottom:10px;font-size:18px}
.Grocery .item ~ .item{min-width:0}
.Grocery main{padding-bottom:30px}
.Grocery .item img:hover{outline-offset:-2px}
@media(max-width:700px){.Grocery main{grid-template-columns:1fr 1fr}.Grocery .hero:after{display:none}.Grocery .hero p{max-width:100%}.Grocery .item{padding:11px;margin:4px}.Grocery .item h2{font-size:18px}.Grocery .item img{height:112px}.Grocery header{gap:8px;font-size:13px}.Grocery header strong{font-size:20px}.Grocery button{padding:10px}.Grocery .hero h1{font-size:13vw}}
`;
function setupBasket() {
  const bag = new Map(),
    panel = document.querySelector("#bag"),
    count = document.querySelector("#count"),
    lines = panel.querySelector("div");
  const money = (amount) => "₹" + (amount / 100).toFixed(2);
  const status=panel.querySelector("output");
  const key='sq-basket:'+location.pathname.replace(/[^/]*$/,'')+document.querySelector('header strong').textContent
  try{
    const saved=JSON.parse(sessionStorage.getItem(key)||'{}')
    for(const btn of document.querySelectorAll('.addItem')){
      const id=btn.dataset.sku,qty=saved[id]
      if(Number.isInteger(qty)&&qty>0&&qty<=99)
        bag.set(id,{qty,title:btn.closest('section').querySelector('h1,h2').textContent,price:btn.dataset.price?Number(btn.dataset.price):null})
    }
  }catch{}
  function draw() {
    try{sessionStorage.setItem(key,JSON.stringify(Object.fromEntries([...bag].map(([id,row])=>[id,row.qty]))))}catch{}
    lines.replaceChildren();
    let total = 0,
      units = 0,
      priced = true;
    for (const [id, item] of bag) {
      units += item.qty;
      if (!Number.isSafeInteger(item.price)) priced = false;
      else total += item.qty * item.price;
      const row = document.createElement("p");
      row.textContent =
        item.title +
        " × " +
        item.qty +
        (item.price ? " · " + money(item.qty * item.price) : "") +
        " ";
      for (const n of [-1, 1]) {
        let btn = document.createElement("button");
        btn.textContent = n === 1 ? "+" : "−";
        btn.setAttribute(
          "aria-label",
          (n === 1 ? "Add " : "Remove ") + item.title,
        );
        btn.onclick = () => {
          item.qty = Math.min(99, item.qty + n);
          if (!item.qty) bag.delete(id);
          draw();
        };
        row.append(btn);
      }
      lines.append(row);
    }
    count.textContent = units;
    if (!units) lines.textContent = "Your cart is empty.";
    if (units && priced) {
      let subtotal = document.createElement("b");
      subtotal.textContent = "Subtotal " + money(total);
      lines.append(subtotal);
    }
    status.textContent=units&&!priced?'Prices are unavailable for some items.':''
  }
  document.querySelector("#openBag").onclick = () => panel.showModal();
  panel.querySelector("button").onclick = () => panel.close();
  document.querySelectorAll(".addItem").forEach(
    (btn) =>
      (btn.onclick = () => {
        const id = btn.dataset.sku;
        const item = bag.get(id) || {
          qty: 0,
          title: btn.closest("section").querySelector("h1,h2").textContent,
          price: btn.dataset.price ? Number(btn.dataset.price) : null,
        };
        item.qty = Math.min(item.qty + 1, 99);
        bag.set(id, item);
        draw();
        panel.showModal();
      }),
  );
  draw();
}
