const DAY_MS = 24 * 60 * 60 * 1000;

const categoryData = [
  {
    name: "Dairy",
    slug: "dairy",
    code: "DAI",
    gstRate: 5,
    unit: "pcs",
    perishable: true,
    margin: 0.82,
    products: [
      ["Taaza Toned Milk 500 ml", "Amul", 34, 0],
      ["Gold Full Cream Milk 500 ml", "Amul", 36, 0],
      ["Cow Milk 1 L", "Mother Dairy", 68, 0],
      ["Fresh Toned Milk 1 L", "Nandini", 54, 0],
      ["Classic Curd 400 g", "Mother Dairy", 38, 5],
      ["Masti Dahi 400 g", "Amul", 40, 5],
      ["Malai Paneer 200 g", "Amul", 92, 5],
      ["Fresh Paneer 200 g", "Mother Dairy", 88, 5],
      ["Pasteurised Butter 100 g", "Amul", 58, 12],
      ["Salted Butter 100 g", "Nandini", 56, 12],
      ["Processed Cheese Slices 200 g", "Amul", 142, 12],
      ["Cheese Cubes 200 g", "Britannia", 155, 12],
      ["Pure Cow Ghee 500 ml", "Nandini", 315, 12],
      ["Pure Ghee 500 ml", "Amul", 328, 12],
      ["Fresh Cream 250 ml", "Amul", 72, 5],
      ["Spiced Buttermilk 500 ml", "Amul", 25, 5],
      ["Sweet Lassi 200 ml", "Mother Dairy", 28, 5],
      ["Greek Yogurt 400 g", "Epigamia", 115, 5],
      ["Dairy Whitener 500 g", "Amul", 248, 18],
      ["Sweetened Condensed Milk 380 g", "Nestle", 148, 18]
    ]
  },
  {
    name: "Beverages",
    slug: "beverages",
    code: "BEV",
    gstRate: 12,
    unit: "pcs",
    perishable: false,
    margin: 0.78,
    products: [
      ["Assam Tea 250 g", "Tata Tea", 145, 5],
      ["Premium Tea 500 g", "Red Label", 285, 5],
      ["Green Tea Bags 25 ct", "Tetley", 165, 5],
      ["Instant Coffee 100 g", "Nescafe", 315, 18],
      ["Classic Instant Coffee 100 g", "Bru", 285, 18],
      ["Mango Drink 1 L", "Maaza", 78, 12],
      ["Mango Drink 1.2 L", "Frooti", 85, 12],
      ["Orange Juice 1 L", "Real", 120, 12],
      ["Mixed Fruit Juice 1 L", "Tropicana", 125, 12],
      ["Lemon Soda 750 ml", "Limca", 40, 28],
      ["Cola 750 ml", "Thums Up", 42, 28],
      ["Orange Soda 750 ml", "Mirinda", 42, 28],
      ["Packaged Drinking Water 1 L", "Bisleri", 20, 0],
      ["Packaged Drinking Water 2 L", "Kinley", 30, 0],
      ["Coconut Water 200 ml", "CocoFit", 45, 12],
      ["Energy Drink 250 ml", "Red Bull", 125, 28],
      ["Malt Health Drink 500 g", "Bournvita", 245, 18],
      ["Chocolate Health Drink 500 g", "Complan", 275, 18],
      ["Rose Sharbat 750 ml", "Rooh Afza", 175, 12],
      ["Apple Cider Vinegar Drink 500 ml", "Raw Pressery", 110, 12]
    ]
  },
  {
    name: "Snacks",
    slug: "snacks",
    code: "SNK",
    gstRate: 12,
    unit: "pack",
    perishable: false,
    margin: 0.76,
    products: [
      ["Classic Salted Potato Chips 52 g", "Lay's", 20, 12],
      ["Magic Masala Potato Chips 52 g", "Lay's", 20, 12],
      ["Cream Onion Potato Chips 52 g", "Bingo", 20, 12],
      ["Masala Potato Chips 52 g", "Uncle Chipps", 20, 12],
      ["Aloo Bhujia 200 g", "Haldiram's", 68, 12],
      ["Moong Dal 200 g", "Haldiram's", 72, 12],
      ["Khatta Meetha Mix 200 g", "Haldiram's", 68, 12],
      ["Peanut Chikki 100 g", "Lotte", 40, 12],
      ["Salted Peanuts 200 g", "Too Yumm", 65, 12],
      ["Masala Peanuts 150 g", "Haldiram's", 58, 12],
      ["Butter Popcorn 90 g", "Act II", 45, 12],
      ["Cheese Popcorn 90 g", "Act II", 50, 12],
      ["Salted Crackers 200 g", "Monaco", 42, 12],
      ["Masala Crackers 200 g", "Bikaji", 48, 12],
      ["Roasted Makhana 80 g", "Farmley", 115, 12],
      ["Trail Mix 200 g", "Happilo", 195, 12],
      ["Roasted Cashews 100 g", "Happilo", 165, 12],
      ["Banana Chips 200 g", "Kerala Naturals", 95, 12],
      ["Cheese Nachos 150 g", "Cornitos", 78, 12],
      ["Masala Puffed Rice 200 g", "Bikaji", 55, 12]
    ]
  },
  {
    name: "Grocery",
    slug: "grocery",
    code: "GRC",
    gstRate: 5,
    unit: "pack",
    perishable: false,
    margin: 0.84,
    products: [
      ["Basmati Rice 1 kg", "India Gate", 145, 5],
      ["Everyday Rice 5 kg", "Daawat", 425, 5],
      ["Whole Wheat Atta 5 kg", "Aashirvaad", 285, 5],
      ["Sharbati Atta 5 kg", "Fortune", 265, 5],
      ["Toor Dal 1 kg", "Tata Sampann", 168, 5],
      ["Moong Dal 1 kg", "Tata Sampann", 145, 5],
      ["Masoor Dal 1 kg", "Fortune", 112, 5],
      ["Chana Dal 1 kg", "Tata Sampann", 108, 5],
      ["Refined Sugar 1 kg", "Madhur", 52, 5],
      ["Iodised Salt 1 kg", "Tata Salt", 28, 0],
      ["Besan 1 kg", "Rajdhani", 112, 5],
      ["Maida 1 kg", "Aashirvaad", 58, 5],
      ["Poha 1 kg", "Dhanashree", 78, 5],
      ["Rolled Oats 1 kg", "Quaker", 195, 5],
      ["Masala Oats 400 g", "Saffola", 125, 12],
      ["Penne Pasta 500 g", "Del Monte", 115, 12],
      ["Instant Noodles Pack of 4", "Maggi", 56, 12],
      ["Vermicelli 400 g", "Bambino", 48, 5],
      ["Corn Flakes 500 g", "Kellogg's", 195, 18],
      ["Baking Soda 100 g", "Weikfield", 32, 18]
    ]
  },
  {
    name: "Personal Care",
    slug: "personal-care",
    code: "PER",
    gstRate: 18,
    unit: "pcs",
    perishable: false,
    margin: 0.74,
    products: [
      ["Neem Soap 4 x 100 g", "Medimix", 145, 18],
      ["Moisturising Soap 4 x 100 g", "Dove", 225, 18],
      ["Sandal Soap 4 x 125 g", "Mysore Sandal", 255, 18],
      ["Fresh Shampoo 340 ml", "Sunsilk", 225, 18],
      ["Anti-Dandruff Shampoo 180 ml", "Head & Shoulders", 245, 18],
      ["Daily Care Shampoo 340 ml", "Clinic Plus", 185, 18],
      ["Herbal Toothpaste 150 g", "Dabur", 105, 18],
      ["Salt Toothpaste 200 g", "Colgate", 125, 18],
      ["Sensitive Toothpaste 100 g", "Sensodyne", 185, 18],
      ["Soft Toothbrush 2 ct", "Oral-B", 115, 18],
      ["Medium Toothbrush 2 ct", "Colgate", 88, 18],
      ["Fresh Deodorant 150 ml", "Nivea", 235, 18],
      ["Body Lotion 400 ml", "Vaseline", 325, 18],
      ["Aloe Vera Gel 150 ml", "Patanjali", 115, 18],
      ["Face Wash 100 g", "Himalaya", 145, 18],
      ["Sunscreen Lotion SPF 30 100 ml", "Lakme", 345, 18],
      ["Hair Oil 300 ml", "Parachute", 165, 18],
      ["Hair Colour Natural Black", "Godrej Expert", 38, 18],
      ["Sanitary Pads XL 7 ct", "Whisper", 85, 12],
      ["Baby Diapers Medium 10 ct", "Pampers", 245, 12]
    ]
  },
  {
    name: "Household Cleaning",
    slug: "household-cleaning",
    code: "CLN",
    gstRate: 18,
    unit: "pcs",
    perishable: false,
    margin: 0.76,
    products: [
      ["Detergent Powder 1 kg", "Surf Excel", 225, 18],
      ["Detergent Powder 1 kg", "Ariel", 235, 18],
      ["Detergent Bar 4 x 150 g", "Rin", 82, 18],
      ["Liquid Detergent 1 L", "Surf Excel", 235, 18],
      ["Dishwash Bar 4 x 200 g", "Vim", 108, 18],
      ["Dishwash Liquid 750 ml", "Vim", 145, 18],
      ["Floor Cleaner 1 L", "Lizol", 185, 18],
      ["Disinfectant Floor Cleaner 1 L", "Domex", 155, 18],
      ["Toilet Cleaner 1 L", "Harpic", 195, 18],
      ["Toilet Cleaner 500 ml", "Sanifresh", 82, 18],
      ["Glass Cleaner 500 ml", "Colin", 125, 18],
      ["Bathroom Cleaner 500 ml", "Mr Muscle", 145, 18],
      ["Bleach 500 ml", "Presto", 72, 18],
      ["Steel Scrubber 2 ct", "Scotch-Brite", 48, 18],
      ["Kitchen Sponge 3 ct", "Scotch-Brite", 85, 18],
      ["Garbage Bags Medium 30 ct", "Gala", 95, 18],
      ["Paper Towels 2 rolls", "Origami", 125, 12],
      ["Facial Tissues 100 pulls", "Softouch", 68, 12],
      ["Air Freshener Spray 220 ml", "Odonil", 165, 18],
      ["Naphthalene Balls 100 g", "Comfort", 55, 18]
    ]
  },
  {
    name: "Frozen Foods",
    slug: "frozen-foods",
    code: "FRZ",
    gstRate: 12,
    unit: "pack",
    perishable: true,
    margin: 0.78,
    products: [
      ["Green Peas 500 g", "Safal", 95, 5],
      ["Sweet Corn 500 g", "Safal", 105, 5],
      ["Mixed Vegetables 500 g", "McCain", 125, 5],
      ["French Fries 750 g", "McCain", 165, 12],
      ["Aloo Tikki 400 g", "McCain", 145, 12],
      ["Veg Burger Patty 400 g", "ITC Master Chef", 155, 12],
      ["Chicken Nuggets 500 g", "Venky's", 245, 12],
      ["Chicken Sausages 500 g", "Godrej Yummiez", 235, 12],
      ["Fish Fingers 400 g", "ITC Master Chef", 285, 12],
      ["Prawns Medium 250 g", "Freshtohome", 325, 5],
      ["Frozen Paratha 5 ct", "ITC Master Chef", 125, 5],
      ["Aloo Paratha 4 ct", "McCain", 145, 5],
      ["Veg Momos 400 g", "Wow Momo", 185, 12],
      ["Chicken Momos 400 g", "Wow Momo", 225, 12],
      ["Frozen Pizza Margherita 250 g", "ITC Master Chef", 185, 12],
      ["Vanilla Ice Cream 700 ml", "Amul", 225, 18],
      ["Chocolate Ice Cream 700 ml", "Mother Dairy", 245, 18],
      ["Mango Ice Cream 500 ml", "Kwality Wall's", 195, 18],
      ["Frozen Strawberries 250 g", "Fresho", 185, 5],
      ["Frozen Garlic Bread 250 g", "McCain", 135, 12]
    ]
  },
  {
    name: "Bakery",
    slug: "bakery",
    code: "BAK",
    gstRate: 5,
    unit: "pcs",
    perishable: true,
    margin: 0.80,
    products: [
      ["White Sandwich Bread 400 g", "Britannia", 42, 5],
      ["Whole Wheat Bread 400 g", "Harvest Gold", 48, 5],
      ["Multigrain Bread 400 g", "Modern", 58, 5],
      ["Brown Bread 400 g", "Britannia", 52, 5],
      ["Burger Buns 4 ct", "Harvest Gold", 45, 5],
      ["Pav 6 ct", "Modern", 38, 5],
      ["Hot Dog Rolls 4 ct", "English Oven", 52, 5],
      ["Fruit Cake 250 g", "Britannia", 85, 18],
      ["Chocolate Cake 300 g", "Monginis", 165, 18],
      ["Plain Cake 250 g", "Monginis", 95, 18],
      ["Rusk Toast 300 g", "Bisk Farm", 62, 12],
      ["Elaichi Rusk 300 g", "Britannia", 68, 12],
      ["Jeera Cookies 250 g", "Bisk Farm", 75, 12],
      ["Butter Cookies 250 g", "Sunfeast", 82, 12],
      ["Marie Biscuits 250 g", "Britannia", 38, 12],
      ["Cream Biscuits 200 g", "Sunfeast", 42, 18],
      ["Plain Khari 200 g", "Bisk Farm", 58, 12],
      ["Masala Khari 200 g", "Monginis", 68, 12],
      ["Croissant 2 ct", "English Oven", 78, 18],
      ["Cinnamon Roll 2 ct", "Modern", 85, 18]
    ]
  },
  {
    name: "Fruits & Vegetables",
    slug: "fruits-vegetables",
    code: "FVG",
    gstRate: 0,
    unit: "kg",
    perishable: true,
    margin: 0.82,
    products: [
      ["Shimla Apples 1 kg", "Fresho", 185, 0],
      ["Robusta Bananas 1 kg", "Fresho", 62, 0],
      ["Nagpur Oranges 1 kg", "Fresho", 95, 0],
      ["Kashmir Pears 1 kg", "Fresho", 165, 0],
      ["Green Grapes 500 g", "Fresho", 78, 0],
      ["Pomegranate 1 kg", "Fresho", 195, 0],
      ["Alphonso Mangoes 1 kg", "Fresho", 245, 0],
      ["Papaya 1 kg", "Fresho", 58, 0],
      ["Potatoes 1 kg", "Fresho", 34, 0],
      ["Onions 1 kg", "Fresho", 42, 0],
      ["Tomatoes 1 kg", "Fresho", 48, 0],
      ["Carrots 500 g", "Fresho", 38, 0],
      ["Green Capsicum 500 g", "Fresho", 52, 0],
      ["Cucumber 1 kg", "Fresho", 45, 0],
      ["Cauliflower 1 pc", "Fresho", 42, 0],
      ["Spinach 250 g", "Fresho", 28, 0],
      ["Coriander Leaves 100 g", "Fresho", 18, 0],
      ["Green Peas 500 g", "Fresho", 68, 0],
      ["Lemons 500 g", "Fresho", 45, 0],
      ["Garlic 250 g", "Fresho", 48, 0]
    ]
  },
  {
    name: "Chocolates",
    slug: "chocolates",
    code: "CHO",
    gstRate: 18,
    unit: "pcs",
    perishable: false,
    margin: 0.78,
    products: [
      ["Dairy Milk Silk 60 g", "Cadbury", 85, 18],
      ["Dairy Milk Fruit & Nut 80 g", "Cadbury", 110, 18],
      ["KitKat 4 Finger 38 g", "Nestle", 40, 18],
      ["Munch Max 40 g", "Nestle", 30, 18],
      ["5 Star 40 g", "Cadbury", 30, 18],
      ["Perk Chocolate Wafer 40 g", "Cadbury", 25, 18],
      ["Dark Chocolate 70% 80 g", "Amul", 115, 18],
      ["Milk Chocolate Bar 150 g", "Amul", 125, 18],
      ["Hazelnut Chocolate 100 g", "Hershey's", 145, 18],
      ["Kisses Milk Chocolates 100 g", "Hershey's", 185, 18],
      ["Choco Wafer Rolls 75 g", "Loacker", 125, 18],
      ["Chocolate Eclairs 200 g", "Cadbury", 95, 18],
      ["Coffee Toffee 200 g", "Pulse", 75, 18],
      ["Fruit Chews 150 g", "Candyman", 55, 18],
      ["Almond Chocolate Bar 100 g", "Lindt", 325, 18],
      ["White Chocolate Bar 100 g", "Amul", 95, 18],
      ["Chocolate Coated Wafers 100 g", "Sunfeast", 68, 18],
      ["Peanut Chocolate Bar 50 g", "Snickers", 50, 18],
      ["Caramel Nougat Bar 50 g", "Mars", 55, 18],
      ["Assorted Chocolate Box 180 g", "Cadbury", 285, 18]
    ]
  },
  {
    name: "Cooking Oil",
    slug: "cooking-oil",
    code: "OIL",
    gstRate: 5,
    unit: "l",
    perishable: false,
    margin: 0.88,
    products: [
      ["Refined Sunflower Oil 1 L", "Fortune", 145, 5],
      ["Refined Sunflower Oil 5 L", "Saffola", 715, 5],
      ["Kachi Ghani Mustard Oil 1 L", "Fortune", 175, 5],
      ["Mustard Oil 5 L", "Engine", 785, 5],
      ["Refined Soybean Oil 1 L", "Sundrop", 155, 5],
      ["Soybean Oil 5 L", "Fortune", 735, 5],
      ["Groundnut Oil 1 L", "Gulab", 205, 5],
      ["Cold Pressed Groundnut Oil 1 L", "Dhara", 245, 5],
      ["Rice Bran Oil 1 L", "Fortune", 165, 5],
      ["Rice Bran Oil 5 L", "Saffola", 785, 5],
      ["Coconut Oil 500 ml", "Parachute", 165, 5],
      ["Coconut Oil 1 L", "KLF", 285, 5],
      ["Olive Pomace Oil 1 L", "Figaro", 525, 5],
      ["Extra Virgin Olive Oil 500 ml", "Borges", 695, 5],
      ["Blended Vegetable Oil 1 L", "Gemini", 155, 5],
      ["Palmolein Oil 1 L", "Freedom", 135, 5],
      ["Sesame Oil 500 ml", "Idhayam", 185, 5],
      ["Filtered Sesame Oil 1 L", "Idhayam", 345, 5],
      ["Avocado Oil 250 ml", "Borges", 575, 5],
      ["Gingelly Oil 500 ml", "Anjali", 195, 5]
    ]
  }
];

const makeEan13 = (sequence) => {
  const body = `29${String(sequence).padStart(10, "0")}`;
  const weightedSum = [...body].reduce(
    (sum, digit, index) => sum + Number(digit) * (index % 2 === 0 ? 1 : 3),
    0
  );
  return `${body}${(10 - (weightedSum % 10)) % 10}`;
};

export const getSeedProductImageType = (categorySlug, productName) => {
  const name = productName.toLowerCase();
  if (categorySlug === "dairy") {
    if (/whitener|condensed/.test(name)) return "dairy-powder";
    if (/milk/.test(name)) return "dairy-milk";
    if (/curd|dahi|yogurt|buttermilk|lassi/.test(name)) return "dairy-cultured";
    if (/paneer|cheese/.test(name)) return "dairy-cheese";
    if (/butter/.test(name)) return "dairy-butter";
    if (/ghee/.test(name)) return "dairy-ghee";
    if (/cream/.test(name)) return "dairy-cream";
    return "dairy-cultured";
  }
  if (categorySlug === "beverages") {
    if (/tea/.test(name)) return "beverage-tea";
    if (/coffee/.test(name)) return "beverage-coffee";
    if (/energy drink/.test(name)) return "beverage-can";
    if (/health drink/.test(name)) return "beverage-powder";
    if (/juice|coconut water|mango drink/.test(name)) return "beverage-carton";
    return "beverage-bottle";
  }
  if (categorySlug === "snacks") {
    if (/chips/.test(name)) return "snack-chips";
    if (/peanuts|cashews|makhana|trail mix/.test(name)) return "snack-nuts";
    if (/popcorn/.test(name)) return "snack-popcorn";
    if (/crackers|nachos/.test(name)) return "snack-crackers";
    return "snack-mix";
  }
  if (categorySlug === "grocery") {
    if (/rice|atta|besan|maida|poha|flour/.test(name)) return "grocery-grain";
    if (/dal/.test(name)) return "grocery-pulses";
    if (/pasta|noodles|vermicelli|corn flakes/.test(name)) return "grocery-pasta";
    return "grocery-pantry";
  }
  if (categorySlug === "personal-care") {
    if (/soap/.test(name)) return "care-soap";
    if (/toothpaste|toothbrush/.test(name)) return "care-dental";
    if (/sanitary|diaper/.test(name)) return "care-hygiene";
    return "care-bottle";
  }
  if (categorySlug === "household-cleaning") {
    if (/detergent/.test(name)) return "cleaning-detergent";
    if (/scrubber|sponge/.test(name)) return "cleaning-tools";
    if (/towels|tissues|garbage bags|naphthalene/.test(name)) return "cleaning-home";
    return "cleaning-bottle";
  }
  if (categorySlug === "frozen-foods") {
    if (/peas|corn|vegetables|strawberries/.test(name)) return "frozen-produce";
    if (/chicken|fish|prawns/.test(name)) return "frozen-protein";
    if (/ice cream/.test(name)) return "frozen-dessert";
    return "frozen-meal";
  }
  if (categorySlug === "bakery") {
    if (/bread|buns|pav|rolls/.test(name)) return "bakery-bread";
    if (/cake|croissant|cinnamon roll/.test(name)) return "bakery-pastry";
    return "bakery-biscuit";
  }
  if (categorySlug === "fruits-vegetables") {
    if (/apples|bananas|oranges|pears|grapes|pomegranate|mangoes|papaya|lemons/.test(name)) {
      return "produce-fruit";
    }
    return "produce-vegetable";
  }
  if (categorySlug === "chocolates") return "chocolate-bar";
  if (categorySlug === "cooking-oil") return "oil-bottle";
  return "generic-product";
};

let productSequence = 0;
export const seedCategories = categoryData.map(({ products, ...category }) => category);
export const seedProducts = categoryData.flatMap((category) =>
  category.products.map(([label, brand, sellingPrice, gstRate], index) => {
    productSequence += 1;
    const sku = `SM-${category.code}-${String(index + 1).padStart(3, "0")}`;
    return {
      seedKey: `smartmart-supermarket-v1:${sku}`,
      sku,
      barcode: makeEan13(productSequence),
      name: `${brand} ${label}`,
      brand,
      categoryName: category.name,
      categorySlug: category.slug,
      perishable: category.perishable,
      imageType: getSeedProductImageType(category.slug, `${brand} ${label}`),
      imageUrl: `/product-images/${sku}.svg`,
      unit: category.unit,
      gstRate,
      costPrice: Math.round(sellingPrice * category.margin * 100) / 100,
      sellingPrice,
      minStockLevel: 8 + (productSequence % 5),
      description: `${category.name} supermarket item for SmartMart POS and inventory testing.`
    };
  })
);

export const buildSeedBatches = (product, sequence, now = new Date()) => {
  const manufacturingDate = (daysAgo) =>
    new Date(now.getTime() - daysAgo * DAY_MS);
  const quantityA = 24 + (sequence % 29);
  const quantityB = 30 + ((sequence * 7) % 37);
  const expiryDate = (daysAhead) =>
    new Date(now.getTime() + daysAhead * DAY_MS);
  const batchExpiry = product.perishable
    ? [expiryDate(30 + (sequence % 60)), expiryDate(120 + (sequence % 120))]
    : [null, null];

  return [
    {
      productId: product._id,
      batchNo: `SMDEMO-V1-${product.sku}-A`,
      quantity: quantityA,
      purchasePrice: product.costPrice,
      manufacturingDate: manufacturingDate(8 + (sequence % 15)),
      expiryDate: batchExpiry[0]
    },
    {
      productId: product._id,
      batchNo: `SMDEMO-V1-${product.sku}-B`,
      quantity: quantityB,
      purchasePrice: product.costPrice,
      manufacturingDate: manufacturingDate(25 + (sequence % 20)),
      expiryDate: batchExpiry[1]
    }
  ];
};

export const getSeedStockTotal = (sequence) =>
  24 + (sequence % 29) + 30 + ((sequence * 7) % 37);

export const validateSeedData = () => {
  const keys = new Set();
  const skus = new Set();
  const barcodes = new Set();
  const names = new Set();
  const categoryCounts = new Map(
    seedCategories.map((category) => [category.slug, 0])
  );

  for (const product of seedProducts) {
    const barcodeBody = product.barcode.slice(0, 12);
    const barcodeCheckDigit =
      (10 -
        ([...barcodeBody].reduce(
          (sum, digit, index) =>
            sum + Number(digit) * (index % 2 === 0 ? 1 : 3),
          0
        ) %
          10)) %
      10;
    if (keys.has(product.seedKey) || skus.has(product.sku) ||
      barcodes.has(product.barcode) || names.has(product.name)) {
      throw new Error(`Duplicate seed product identity found for '${product.sku}'.`);
    }
    if (
      !/^[0-9]{13}$/.test(product.barcode) ||
      Number(product.barcode[12]) !== barcodeCheckDigit ||
      !product.barcode.startsWith("29") ||
      !/^[A-Z0-9_-]{2,40}$/.test(product.sku) ||
      !categoryCounts.has(product.categorySlug) ||
      !/^[a-z0-9-]+$/.test(product.imageType) ||
      product.imageUrl !== `/product-images/${product.sku}.svg` ||
      product.costPrice <= 0 ||
      product.costPrice >= product.sellingPrice ||
      ![0, 5, 12, 18, 28].includes(product.gstRate)
    ) {
      throw new Error(`Invalid seed product data found for '${product.sku}'.`);
    }
    categoryCounts.set(
      product.categorySlug,
      categoryCounts.get(product.categorySlug) + 1
    );
    keys.add(product.seedKey);
    skus.add(product.sku);
    barcodes.add(product.barcode);
    names.add(product.name);
  }

  if ([...categoryCounts.values()].some((count) => count === 0)) {
    throw new Error("Every seed category must contain at least one product.");
  }

  return {
    categoryCount: seedCategories.length,
    productCount: seedProducts.length,
    productsPerCategory: Object.fromEntries(categoryCounts)
  };
};
