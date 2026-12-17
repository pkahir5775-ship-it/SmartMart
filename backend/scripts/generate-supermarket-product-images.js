import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { seedProducts } from "./supermarket-seed-data.js";

const artworkByType = {
  "dairy-milk": { shape: "carton", label: "FRESH MILK", background: "#eef8ff", primary: "#5ba8d8", accent: "#d7efff" },
  "dairy-cultured": { shape: "tub", label: "CULTURED DAIRY", background: "#f3f6ff", primary: "#7185d5", accent: "#dfe6ff" },
  "dairy-cheese": { shape: "wedge", label: "CHEESE", background: "#fff8df", primary: "#e5aa3d", accent: "#ffe8a6" },
  "dairy-butter": { shape: "wrapper", label: "BUTTER", background: "#fff9db", primary: "#e5bd45", accent: "#ffed9d" },
  "dairy-ghee": { shape: "bottle", label: "PURE GHEE", background: "#fff5d8", primary: "#d5a12b", accent: "#ffe5a0" },
  "dairy-cream": { shape: "tub", label: "FRESH CREAM", background: "#fff2f3", primary: "#d987a1", accent: "#f8d8e1" },
  "dairy-powder": { shape: "tin", label: "DAIRY POWDER", background: "#f7f1e8", primary: "#a17851", accent: "#e8d5bc" },
  "beverage-tea": { shape: "box", label: "TEA", background: "#eff7e9", primary: "#5b8748", accent: "#d6e8c8" },
  "beverage-coffee": { shape: "jar", label: "COFFEE", background: "#f5eee7", primary: "#765341", accent: "#e4d1bf" },
  "beverage-bottle": { shape: "bottle", label: "BEVERAGE", background: "#edf7ff", primary: "#3389bb", accent: "#cfeaff" },
  "beverage-carton": { shape: "carton", label: "JUICE", background: "#fff3e5", primary: "#ed9a32", accent: "#ffdfad" },
  "beverage-powder": { shape: "tin", label: "HEALTH DRINK", background: "#f7efff", primary: "#8a5ab8", accent: "#e7d4f7" },
  "beverage-can": { shape: "can", label: "ENERGY", background: "#fff0ed", primary: "#d94e3d", accent: "#ffd1c9" },
  "snack-chips": { shape: "pouch", label: "CRISPY CHIPS", background: "#fff4e7", primary: "#df8034", accent: "#ffd8ab" },
  "snack-nuts": { shape: "pouch", label: "NUTS & MIX", background: "#f7f0e7", primary: "#9b6845", accent: "#e8d0b8" },
  "snack-popcorn": { shape: "tub", label: "POPCORN", background: "#fff4e2", primary: "#e7a532", accent: "#ffdf91" },
  "snack-crackers": { shape: "box", label: "CRACKERS", background: "#fff6e6", primary: "#bf8b42", accent: "#f2dfb6" },
  "snack-mix": { shape: "pouch", label: "SAVOURY SNACK", background: "#fff0e9", primary: "#ca6546", accent: "#ffd0bd" },
  "grocery-grain": { shape: "bag", label: "GRAINS & FLOUR", background: "#f5f2e7", primary: "#a88a4c", accent: "#e7dbb2" },
  "grocery-pulses": { shape: "bag", label: "PULSES", background: "#f4f3e7", primary: "#849847", accent: "#dce4b5" },
  "grocery-pasta": { shape: "box", label: "PANTRY", background: "#fff4e3", primary: "#d8963a", accent: "#f7dfb3" },
  "grocery-pantry": { shape: "bag", label: "KITCHEN ESSENTIAL", background: "#f2f5ee", primary: "#829b6c", accent: "#dce8cf" },
  "care-soap": { shape: "soap", label: "BATH SOAP", background: "#f1f8f6", primary: "#55a18b", accent: "#cce8df" },
  "care-bottle": { shape: "bottle", label: "PERSONAL CARE", background: "#f2f2ff", primary: "#786fc4", accent: "#dcd9fa" },
  "care-dental": { shape: "tube", label: "DENTAL CARE", background: "#eef8ff", primary: "#418fc3", accent: "#ceeaff" },
  "care-hygiene": { shape: "packet", label: "HYGIENE CARE", background: "#fff1f6", primary: "#ca7096", accent: "#f6d5e2" },
  "cleaning-detergent": { shape: "box", label: "LAUNDRY CARE", background: "#eff7ff", primary: "#4b8fc1", accent: "#cce5f8" },
  "cleaning-bottle": { shape: "bottle", label: "HOME CLEANING", background: "#eff8f2", primary: "#48946c", accent: "#cce8d6" },
  "cleaning-tools": { shape: "sponge", label: "CLEANING TOOL", background: "#fff7e7", primary: "#dfa83d", accent: "#ffe6a8" },
  "cleaning-home": { shape: "tissue", label: "HOME ESSENTIAL", background: "#f3f6fb", primary: "#8195b4", accent: "#dbe3ef" },
  "frozen-produce": { shape: "pouch", label: "FROZEN PRODUCE", background: "#edf8f4", primary: "#4e9a76", accent: "#cceadd" },
  "frozen-protein": { shape: "tray", label: "FROZEN PROTEIN", background: "#fff0ed", primary: "#ba6c60", accent: "#f3d0c8" },
  "frozen-meal": { shape: "box", label: "FROZEN MEAL", background: "#eff6ff", primary: "#6485c6", accent: "#d5e2fb" },
  "frozen-dessert": { shape: "dessert", label: "ICE CREAM", background: "#fff1f4", primary: "#d77d99", accent: "#f7d3dd" },
  "bakery-bread": { shape: "bread", label: "BAKERY BREAD", background: "#fff5e8", primary: "#c7833d", accent: "#f2d2a4" },
  "bakery-pastry": { shape: "cake", label: "BAKERY TREAT", background: "#fff1ee", primary: "#c9775e", accent: "#f4d0c3" },
  "bakery-biscuit": { shape: "biscuits", label: "BAKERY BISCUITS", background: "#fbf3e7", primary: "#a77a4f", accent: "#e8d3b6" },
  "produce-fruit": { shape: "fruit", label: "FRESH FRUIT", background: "#fff3e9", primary: "#e06d48", accent: "#ffd6b9" },
  "produce-vegetable": { shape: "vegetable", label: "FRESH VEGETABLE", background: "#f0f7e9", primary: "#6d9d4d", accent: "#d8e9c5" },
  "chocolate-bar": { shape: "chocolate", label: "CHOCOLATE", background: "#f7efea", primary: "#79503e", accent: "#dfc4b4" },
  "oil-bottle": { shape: "bottle", label: "COOKING OIL", background: "#fff8df", primary: "#bd9b2c", accent: "#f1e39b" },
  "generic-product": { shape: "bag", label: "SUPERMARKET ITEM", background: "#f2f4f8", primary: "#718096", accent: "#d9e0e9" }
};

const shapes = {
  carton: (c) => `<path d="M116 111 149 84h86v169H116z" fill="${c.primary}"/><path d="M116 111 149 84v34h-33z" fill="${c.accent}"/><path d="M149 84h86v29h-86z" fill="${c.primary}"/><path d="M177 84h27v15h-27z" fill="#fff" opacity=".8"/>`,
  bottle: (c) => `<path d="M158 87h44v30l18 19v103c0 10-8 18-18 18h-44c-10 0-18-8-18-18V136l18-19z" fill="${c.primary}"/><path d="M163 72h34v20h-34z" rx="4" fill="${c.accent}"/><path d="M148 153h64v55h-64z" rx="8" fill="#fff" opacity=".9"/>`,
  jar: (c) => `<path d="M143 102h74v18h-74z" rx="5" fill="${c.accent}"/><rect x="134" y="118" width="92" height="130" rx="18" fill="${c.primary}"/><path d="M141 157h78v55h-78z" rx="8" fill="#fff" opacity=".9"/>`,
  tub: (c) => `<path d="M126 127h108l-12 116h-84z" fill="${c.primary}"/><path d="M119 111h122v22H119z" rx="8" fill="${c.accent}"/><path d="M137 159h86v49h-86z" rx="6" fill="#fff" opacity=".9"/>`,
  wedge: (c) => `<path d="m105 211 44-103 108 104-20 34H126z" fill="${c.primary}"/><path d="m149 108 108 104-55-12z" fill="${c.accent}"/><circle cx="158" cy="188" r="7" fill="#fff" opacity=".8"/><circle cx="194" cy="211" r="6" fill="#fff" opacity=".8"/><circle cx="225" cy="224" r="5" fill="#fff" opacity=".8"/>`,
  wrapper: (c) => `<path d="m105 137 21 18v69l-21 17zm150 0-21 18v69l21 17z" fill="${c.accent}"/><rect x="124" y="137" width="112" height="104" rx="12" fill="${c.primary}"/><path d="M134 160h92v56h-92z" rx="8" fill="#fff" opacity=".9"/>`,
  tin: (c) => `<rect x="125" y="108" width="110" height="140" rx="12" fill="${c.primary}"/><ellipse cx="180" cy="111" rx="55" ry="12" fill="${c.accent}"/><path d="M136 157h88v56h-88z" rx="7" fill="#fff" opacity=".9"/>`,
  box: (c) => `<path d="m119 112 26-21h96v146H119z" fill="${c.primary}"/><path d="m119 112 26-21v25h-26z" fill="${c.accent}"/><path d="M137 151h87v62h-87z" rx="7" fill="#fff" opacity=".9"/>`,
  pouch: (c) => `<path d="m126 103 108 0 14 26-7 116H119l-7-116z" fill="${c.primary}"/><path d="M126 103h108l-8 17h-92z" fill="${c.accent}"/><path d="M133 158h94v54h-94z" rx="8" fill="#fff" opacity=".9"/>`,
  can: (c) => `<rect x="133" y="104" width="94" height="145" rx="18" fill="${c.primary}"/><ellipse cx="180" cy="108" rx="47" ry="13" fill="${c.accent}"/><path d="M141 157h78v55h-78z" rx="7" fill="#fff" opacity=".9"/>`,
  bag: (c) => `<path d="M129 115h102l15 132H114z" fill="${c.primary}"/><path d="M145 115v-16c0-16 12-28 35-28s35 12 35 28v16" fill="none" stroke="${c.accent}" stroke-width="10"/><path d="M130 157h100v57H130z" rx="7" fill="#fff" opacity=".9"/>`,
  soap: (c) => `<rect x="115" y="132" width="130" height="88" rx="38" fill="${c.primary}"/><path d="M135 148c18-14 40-15 58-9" fill="none" stroke="${c.accent}" stroke-width="9" stroke-linecap="round"/><circle cx="174" cy="179" r="21" fill="#fff" opacity=".72"/>`,
  tube: (c) => `<path d="m140 99 80 0-12 127-28 24-28-24z" fill="${c.primary}"/><path d="M140 99h80l-5 24h-70z" fill="${c.accent}"/><rect x="166" y="246" width="28" height="15" rx="4" fill="${c.accent}"/><path d="M148 157h64v47h-64z" rx="6" fill="#fff" opacity=".9"/>`,
  packet: (c) => `<rect x="122" y="102" width="116" height="151" rx="14" fill="${c.primary}"/><path d="M130 114h100v18H130z" fill="${c.accent}"/><path d="M137 157h86v55h-86z" rx="7" fill="#fff" opacity=".9"/>`,
  sponge: (c) => `<rect x="112" y="132" width="136" height="93" rx="20" fill="${c.primary}"/><path d="M112 154h136v25H112z" fill="${c.accent}"/>${[0, 1, 2, 3].map((i) => `<circle cx="${139 + i * 27}" cy="202" r="5" fill="#fff" opacity=".7"/>`).join("")}`,
  tissue: (c) => `<rect x="112" y="133" width="136" height="92" rx="18" fill="${c.primary}"/><path d="M157 135c3-29 40-36 47-3l-5 29h-38z" fill="#fff" opacity=".9"/><path d="M139 184h82v24h-82z" rx="6" fill="${c.accent}"/>`,
  tray: (c) => `<rect x="106" y="151" width="148" height="82" rx="20" fill="${c.primary}"/><rect x="116" y="136" width="128" height="72" rx="17" fill="${c.accent}"/><ellipse cx="157" cy="169" rx="25" ry="19" fill="#e69a72"/><ellipse cx="203" cy="174" rx="21" ry="16" fill="#cf775c"/>`,
  dessert: (c) => `<path d="M129 143h102l-10 99h-82z" fill="${c.primary}"/><path d="M121 126h118v24H121z" rx="10" fill="${c.accent}"/><circle cx="180" cy="124" r="31" fill="#fff" opacity=".92"/><circle cx="162" cy="120" r="15" fill="${c.accent}"/>`,
  bread: (c) => `<path d="M112 226v-48c0-42 30-73 68-73s68 31 68 73v48z" fill="${c.primary}"/><path d="M151 124c-14 18-17 34-17 48m47-66c-13 22-15 43-14 64m48-48c-12 19-14 34-13 49" stroke="${c.accent}" stroke-width="9" stroke-linecap="round"/>`,
  cake: (c) => `<path d="m108 208 75-100 72 100v34H108z" fill="${c.primary}"/><path d="m108 208 75 28 72-28v20l-72 29-75-29z" fill="${c.accent}"/><path d="M183 108c-9-24 13-38 28-25 13 12 1 26-8 30" fill="#fff" opacity=".9"/>`,
  biscuits: (c) => [0, 1, 2, 3].map((i) => `<circle cx="${147 + (i % 2) * 63}" cy="${151 + Math.floor(i / 2) * 57}" r="29" fill="${c.primary}"/><circle cx="${147 + (i % 2) * 63}" cy="${151 + Math.floor(i / 2) * 57}" r="20" fill="${c.accent}"/><circle cx="${140 + (i % 2) * 63}" cy="${145 + Math.floor(i / 2) * 57}" r="2.5" fill="${c.primary}"/><circle cx="${154 + (i % 2) * 63}" cy="${158 + Math.floor(i / 2) * 57}" r="2.5" fill="${c.primary}"/>`).join(""),
  fruit: (c) => `<circle cx="145" cy="177" r="38" fill="#df6651"/><circle cx="203" cy="185" r="36" fill="#efb43e"/><circle cx="176" cy="143" r="32" fill="#80ae53"/><path d="M177 111q-2-22 15-27m-48 54q-14-17-30-10m88 23q18-17 33-10" fill="none" stroke="#52804c" stroke-width="8" stroke-linecap="round"/>`,
  vegetable: (c) => `<path d="M143 227q-27-70 28-102 59 36 27 102-23 23-55 0z" fill="#e7903d"/><path d="M169 130q-19-40-45-39m52 36q16-42 46-48m-44 51q1-36-5-53" fill="none" stroke="${c.primary}" stroke-width="10" stroke-linecap="round"/><rect x="201" y="146" width="32" height="91" rx="16" transform="rotate(18 217 191)" fill="#6ba45d"/>`,
  chocolate: (c) => `<path d="m115 121 130 0-12 122H127z" fill="${c.primary}"/><path d="M129 151h101v61H129z" fill="${c.accent}"/><path d="M145 151v61m34-61v61m34-61v61M129 181h101" stroke="${c.primary}" stroke-width="4"/>`
};

const escapeXml = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");

const wrapText = (value, maxLength = 28, maxLines = 2) => {
  const words = String(value).split(/\s+/);
  const lines = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length > maxLength && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    lines[maxLines - 1] = `${lines[maxLines - 1].slice(0, maxLength - 3)}...`;
  }
  return lines;
};

export const renderSeedProductImage = (product) => {
  const artwork =
    product.imageType === undefined
      ? artworkByType["generic-product"]
      : artworkByType[product.imageType];
  if (!artwork) {
    throw new Error(`Missing product artwork for image type '${product.imageType}'.`);
  }
  const illustration = shapes[artwork.shape];
  if (!illustration) {
    throw new Error(`Missing illustration shape '${artwork.shape}'.`);
  }
  const title = escapeXml(product.name);
  const brand = escapeXml(product.brand || "SmartMart");
  const lines = wrapText(product.name);
  const nameText = lines
    .map(
      (line, index) =>
        `<tspan x="180" dy="${index === 0 ? 0 : 20}">${escapeXml(line)}</tspan>`
    )
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="360" viewBox="0 0 360 360" role="img" aria-labelledby="title">
  <title id="title">${title}</title>
  <defs>
    <linearGradient id="background" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${artwork.background}"/>
      <stop offset="1" stop-color="#ffffff"/>
    </linearGradient>
  </defs>
  <rect width="360" height="360" rx="28" fill="url(#background)"/>
  <circle cx="302" cy="83" r="35" fill="${artwork.accent}" opacity=".45"/>
  <circle cx="53" cy="261" r="24" fill="${artwork.accent}" opacity=".35"/>
  <text x="24" y="35" fill="#334155" font-family="Arial,sans-serif" font-size="13" font-weight="700">${brand}</text>
  <text x="336" y="35" text-anchor="end" fill="#64748b" font-family="Arial,sans-serif" font-size="9" letter-spacing="1.2">SMARTMART</text>
  <g>${illustration(artwork)}</g>
  <text x="180" y="283" text-anchor="middle" fill="#172033" font-family="Arial,sans-serif" font-size="14" font-weight="700">${nameText}</text>
  <text x="180" y="333" text-anchor="middle" fill="#64748b" font-family="Arial,sans-serif" font-size="9" letter-spacing="1.4">${escapeXml(artwork.label)}</text>
</svg>
`;
};

export const generateSeedProductImages = async () => {
  const outputDirectory = resolve(
    dirname(fileURLToPath(import.meta.url)),
    "../../frontend/public/product-images"
  );
  await mkdir(outputDirectory, { recursive: true });

  for (const product of seedProducts) {
    const filename = `${product.sku}.svg`;
    await writeFile(
      resolve(outputDirectory, filename),
      renderSeedProductImage(product),
      "utf8"
    );
  }

  await writeFile(
    resolve(outputDirectory, "product-fallback.svg"),
    renderSeedProductImage({
      name: "Product image unavailable",
      brand: "SmartMart",
      imageType: "generic-product"
    }),
    "utf8"
  );

  return { imagesCreated: seedProducts.length, outputDirectory };
};

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  generateSeedProductImages()
    .then(({ imagesCreated, outputDirectory }) => {
      console.log(`Generated ${imagesCreated} product illustrations in ${outputDirectory}.`);
    })
    .catch((error) => {
      console.error("Product image generation failed:", error.message);
      process.exitCode = 1;
    });
}
